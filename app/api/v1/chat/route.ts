import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, handleRouteError } from "@/lib/api/responses";
import { createSseResponse } from "@/lib/api/sse";
import { zodIssuesToFieldErrors } from "@/lib/api/validation";
import { embedTexts, streamAnswerWithLlm } from "@/lib/ai/openai-compatible";
import { createAppDatabase } from "@/lib/db/app-database";
import { retrieveEvidence } from "@/lib/retrieval/retriever";
import { rerankEvidence } from "@/lib/retrieval/reranker";
import { rerankWithJina } from "@/lib/retrieval/jina-reranker";
import { buildChatAnswerFromModelOutput } from "@/lib/retrieval/answerer";
import { createConfiguredVectorStore } from "@/lib/vector/qdrant";
import { describeError, logger } from "@/lib/logging/logger";
import type { EvidenceCandidate } from "@/lib/retrieval/types";
import type { VectorMatch } from "@/lib/vector/qdrant-vector-store";

const chatRequestSchema = z.object({
  question: z.string().trim().min(1),
  documentIds: z.array(z.string().min(1)).optional(),
  sessionId: z.string().min(1).optional(),
});

interface ChatRetrievalDependencies {
  embedQuery(question: string): Promise<number[]>;
  vectorSearch(embedding: number[], documentIds: string[], limit: number): Promise<EvidenceCandidate[]>;
  keywordSearch(question: string, documentIds: string[], limit: number): Promise<EvidenceCandidate[]>;
}

export function parseChatRequest(body: unknown) {
  return chatRequestSchema.safeParse(body);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = parseChatRequest(body);

    if (!parsed.success) {
      return apiError(
        422,
        "validation_error",
        "Request validation failed",
        zodIssuesToFieldErrors(parsed.error),
      );
    }

    const db = createAppDatabase();
    const documentIds = parsed.data.documentIds?.length
      ? parsed.data.documentIds
      : await db.listReadyDocumentIds();

    if (documentIds.length === 0) {
      return createSseResponse(async (send) => {
        const answer = {
          answer: "未在文档中找到答案。请先上传并解析 PDF 文档。",
          citations: [],
          supported: false,
        };

        send("start", { type: "start" });
        send("delta", { type: "delta", text: answer.answer });
        send("complete", { type: "complete", answer });
      });
    }

    const vectorStore = createConfiguredVectorStore();
    const candidates = await retrieveChatCandidates(parsed.data.question, documentIds, {
      embedQuery: async (question) => (await embedTexts([question]))[0],
      vectorSearch: async (embedding, ids, limit) => {
        const matches = await vectorStore.query(embedding, ids, limit);
        return resolveVectorEvidence(matches, (chunkIds) => db.getChunksByIds(chunkIds));
      },
      keywordSearch: (question, ids, limit) => db.keywordSearchChunks(question, ids, limit),
    });
    const evidence = await rerankEvidence(parsed.data.question, candidates, rerankWithJina);

    return createSseResponse(async (send) => {
      send("start", { type: "start" });

      if (evidence.length === 0) {
        const answer = {
          answer: "未在文档中找到答案。",
          citations: [],
          supported: false,
        };

        send("delta", { type: "delta", text: answer.answer });
        send("complete", { type: "complete", answer });
        return;
      }

      let raw = "";
      let lastAnswer = "";

      try {
        for await (const chunk of streamAnswerWithLlm(parsed.data.question, evidence)) {
          raw += chunk;
          const partialAnswer = extractPartialAnswer(raw);

          if (partialAnswer.length > lastAnswer.length) {
            const delta = partialAnswer.slice(lastAnswer.length);
            lastAnswer = partialAnswer;
            send("delta", { type: "delta", text: delta });
          }
        }

        const output = JSON.parse(raw) as { answer: string; citationIds: string[] };
        const answer = buildChatAnswerFromModelOutput(output, evidence);

        if (answer.answer.length > lastAnswer.length) {
          send("delta", { type: "delta", text: answer.answer.slice(lastAnswer.length) });
        }
        send("complete", { type: "complete", answer });
      } catch {
        send("error", { type: "error", message: "回答生成失败，请稍后重试。" });
      }
    });
  } catch (error) {
    logger.error("chat.request.failed", {
      error: describeError(error),
    });
    return handleRouteError(error);
  }
}

export async function retrieveChatCandidates(
  question: string,
  documentIds: string[],
  dependencies: ChatRetrievalDependencies,
): Promise<EvidenceCandidate[]> {
  return retrieveEvidence(question, documentIds, {
    embedQuery: dependencies.embedQuery,
    vectorSearch: async (embedding, ids, limit) => {
      try {
        return await dependencies.vectorSearch(embedding, ids, limit);
      } catch (error) {
        logger.error("chat.vector_search.failed", {
          documentCount: ids.length,
          error: describeError(error),
        });
        return [];
      }
    },
    keywordSearch: dependencies.keywordSearch,
  });
}

export async function resolveVectorEvidence(
  matches: VectorMatch[],
  loadChunksByIds: (ids: string[]) => Promise<EvidenceCandidate[]>,
): Promise<EvidenceCandidate[]> {
  const payloadChunks = matches.filter(hasVectorPayload).map((match) => ({
    id: match.id,
    documentId: match.documentId,
    filename: match.filename,
    pageStart: match.pageStart,
    pageEnd: match.pageEnd,
    displayPageStart: match.displayPageStart,
    displayPageEnd: match.displayPageEnd,
    content: match.content,
    quote: match.quote,
    score: match.score,
  }));
  const missingPayloadIds = matches.filter((match) => !hasVectorPayload(match)).map((match) => match.id);
  const chunks = missingPayloadIds.length > 0 ? await loadChunksByIds(missingPayloadIds) : [];
  const scoreById = new Map(matches.map((match) => [match.id, match.score]));

  return [
    ...payloadChunks,
    ...chunks.map((chunk) => ({
      ...chunk,
      score: scoreById.get(chunk.id) ?? chunk.score,
    })),
  ];
}

function hasVectorPayload(match: VectorMatch): match is VectorMatch & {
  documentId: string;
  pageStart: number;
  pageEnd: number;
  displayPageStart: number;
  displayPageEnd: number;
  content: string;
  quote: string;
} {
  return (
    typeof match.documentId === "string" &&
    typeof match.pageStart === "number" &&
    typeof match.pageEnd === "number" &&
    typeof match.displayPageStart === "number" &&
    typeof match.displayPageEnd === "number" &&
    typeof match.content === "string" &&
    typeof match.quote === "string"
  );
}

function extractPartialAnswer(raw: string): string {
  const answerStart = raw.indexOf('"answer"');
  if (answerStart < 0) {
    return "";
  }

  const colon = raw.indexOf(":", answerStart);
  if (colon < 0) {
    return "";
  }

  const quoteStart = raw.indexOf('"', colon);
  if (quoteStart < 0) {
    return "";
  }

  let value = "";
  let escaped = false;

  for (let index = quoteStart + 1; index < raw.length; index += 1) {
    const char = raw[index];

    if (escaped) {
      value += char;
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (char === '"') {
      break;
    }

    value += char;
  }

  return value;
}
