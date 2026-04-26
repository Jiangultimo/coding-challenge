import { getServerEnv } from "@/lib/config/env";
import { logger } from "@/lib/logging/logger";
import { createProxyAwareFetch } from "@/lib/network/server-fetch";
import type { EvidenceCandidate, RerankScore } from "@/lib/retrieval/types";

interface JinaRerankOptions {
  apiKey: string;
  model: string;
  fetcher?: typeof fetch;
}

interface JinaRerankResponse {
  results?: Array<{
    index?: number;
    relevance_score?: number;
  }>;
}

const JINA_RERANK_URL = "https://api.jina.ai/v1/rerank";

export function rerankWithJina(
  question: string,
  candidates: EvidenceCandidate[],
): Promise<RerankScore[]> {
  const env = getServerEnv();

  return rerankWithJinaApi(question, candidates, {
    apiKey: env.JINA_API_KEY,
    model: env.JINA_RERANK_MODEL,
    fetcher: createProxyAwareFetch(),
  });
}

export async function rerankWithJinaApi(
  question: string,
  candidates: EvidenceCandidate[],
  options: JinaRerankOptions,
): Promise<RerankScore[]> {
  if (candidates.length === 0) {
    return [];
  }

  logger.info("jina.rerank.started", {
    model: options.model,
    candidateCount: candidates.length,
  });
  const response = await (options.fetcher ?? fetch)(JINA_RERANK_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${options.apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      query: question,
      documents: candidates.map((candidate) => candidate.content),
      top_n: candidates.length,
      return_documents: false,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    logger.error("jina.rerank.failed", {
      model: options.model,
      status: response.status,
      responseBody: text.slice(0, 500),
    });
    throw new Error(`Jina rerank request failed with status ${response.status}: ${text}`);
  }

  const body = (await response.json()) as JinaRerankResponse;
  const scores = (body.results ?? [])
    .filter((result): result is { index: number; relevance_score: number } =>
      typeof result.index === "number" && typeof result.relevance_score === "number",
    )
    .map((result) => ({
      id: candidates[result.index]?.id,
      relevance: result.relevance_score,
      canAnswer: true,
    }))
    .filter((score): score is RerankScore => Boolean(score.id));

  logger.info("jina.rerank.completed", {
    model: options.model,
    candidateCount: candidates.length,
    scoreCount: scores.length,
  });
  return scores;
}
