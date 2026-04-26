import OpenAI from "openai";
import { getServerEnv } from "@/lib/config/env";
import { buildAnswerPrompt } from "@/lib/ai/prompts";
import { logger } from "@/lib/logging/logger";
import { createProxyAwareFetch } from "@/lib/network/server-fetch";
import type { EvidenceCandidate } from "@/lib/retrieval/types";

type LlmTask = "embedding" | "generation";

function createClient() {
  const env = getServerEnv();

  return {
    env,
    client: new OpenAI({
      apiKey: env.LLM_API_KEY,
      baseURL: env.LLM_BASE_URL,
      fetch: createProxyAwareFetch(),
    }),
  };
}

export function describeLlmError(task: LlmTask, error: unknown): string {
  const cause = error instanceof Error ? error.cause : undefined;
  const code =
    typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string"
      ? cause.code
      : undefined;
  const detail = code ?? (error instanceof Error ? error.message : undefined);

  return `LLM ${task} request failed${detail ? `: ${detail}` : ""}`;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const { client, env } = createClient();
  const batches = chunkTexts(texts, env.LLM_EMBEDDING_BATCH_SIZE);

  try {
    logger.info("llm.embedding.started", {
      model: env.LLM_EMBEDDING_MODEL,
      inputCount: texts.length,
      dimensions: env.EMBEDDING_DIMENSIONS,
      batchCount: batches.length,
      batchSize: env.LLM_EMBEDDING_BATCH_SIZE,
    });
    const embeddings: number[][] = [];

    for (const batch of batches) {
      const response = await client.embeddings.create({
        model: env.LLM_EMBEDDING_MODEL,
        input: batch,
        dimensions: env.EMBEDDING_DIMENSIONS,
      });
      embeddings.push(...response.data.map((item) => item.embedding));
    }

    logger.info("llm.embedding.completed", {
      model: env.LLM_EMBEDDING_MODEL,
      inputCount: texts.length,
      embeddingCount: embeddings.length,
      dimensions: env.EMBEDDING_DIMENSIONS,
      batchCount: batches.length,
    });
    return embeddings;
  } catch (error) {
    const message = describeLlmError("embedding", error);
    logger.error("llm.embedding.failed", {
      model: env.LLM_EMBEDDING_MODEL,
      inputCount: texts.length,
      error: message,
    });
    throw new Error(message);
  }
}

function chunkTexts(texts: string[], batchSize: number): string[][] {
  const chunks: string[][] = [];

  for (let index = 0; index < texts.length; index += batchSize) {
    chunks.push(texts.slice(index, index + batchSize));
  }

  return chunks;
}

export async function generateJson<T>(prompt: string, model: string): Promise<T> {
  const { client } = createClient();

  try {
    logger.info("llm.generation.started", {
      model,
      promptLength: prompt.length,
      stream: false,
    });
    const response = await client.chat.completions.create({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.1,
    });
    const text = response.choices[0]?.message.content ?? "";

    logger.info("llm.generation.completed", {
      model,
      responseLength: text.length,
      stream: false,
    });
    return JSON.parse(text) as T;
  } catch (error) {
    const message = describeLlmError("generation", error);
    logger.error("llm.generation.failed", {
      model,
      error: message,
      stream: false,
    });
    throw new Error(message);
  }
}

export function answerWithLlm(
  question: string,
  evidence: EvidenceCandidate[],
): Promise<{ answer: string; citationIds: string[] }> {
  const { env } = createClient();

  return generateJson<{ answer: string; citationIds: string[] }>(buildAnswerPrompt(question, evidence), env.LLM_CHAT_MODEL);
}

export async function* streamAnswerWithLlm(
  question: string,
  evidence: EvidenceCandidate[],
): AsyncIterable<string> {
  const { client, env } = createClient();

  try {
    logger.info("llm.generation.started", {
      model: env.LLM_CHAT_MODEL,
      evidenceCount: evidence.length,
      stream: true,
    });
    const stream = await client.chat.completions.create({
      model: env.LLM_CHAT_MODEL,
      messages: [{ role: "user", content: buildAnswerPrompt(question, evidence) }],
      response_format: { type: "json_object" },
      temperature: 0.1,
      stream: true,
    });

    for await (const event of stream) {
      const text = event.choices[0]?.delta?.content;
      if (text) {
        yield text;
      }
    }
    logger.info("llm.generation.completed", {
      model: env.LLM_CHAT_MODEL,
      stream: true,
    });
  } catch (error) {
    const message = describeLlmError("generation", error);
    logger.error("llm.generation.failed", {
      model: env.LLM_CHAT_MODEL,
      error: message,
      stream: true,
    });
    throw new Error(message);
  }
}
