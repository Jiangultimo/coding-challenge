import type { ChatAnswer } from "@/lib/types";
import type { EvidenceCandidate } from "@/lib/retrieval/types";

type AnswerGenerator = (
  question: string,
  evidence: EvidenceCandidate[],
) => Promise<{ answer: string; citationIds: string[] }>;

export async function answerQuestion(
  question: string,
  evidence: EvidenceCandidate[],
  generator: AnswerGenerator,
): Promise<ChatAnswer> {
  if (evidence.length === 0) {
    return {
      answer: "未在文档中找到答案。",
      citations: [],
      supported: false,
    };
  }

  const output = await generator(question, evidence);
  return buildChatAnswerFromModelOutput(output, evidence);
}

export function buildChatAnswerFromModelOutput(
  output: { answer: string; citationIds: string[] },
  evidence: EvidenceCandidate[],
): ChatAnswer {
  const evidenceById = new Map(evidence.map((item) => [item.id, item]));
  const citations = output.citationIds
    .map((id) => evidenceById.get(id))
    .filter((item): item is EvidenceCandidate => Boolean(item))
    .map((item) => ({
      documentId: item.documentId,
      filename: item.filename ?? "文档",
      page: item.displayPageStart,
      physicalPage: item.pageStart,
      quote: item.quote,
    }));

  if (citations.length === 0) {
    return {
      answer: "未在文档中找到答案。",
      citations: [],
      supported: false,
    };
  }

  return {
    answer: output.answer,
    citations,
    supported: true,
  };
}
