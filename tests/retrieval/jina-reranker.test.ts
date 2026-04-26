import { describe, expect, it, vi } from "vitest";
import { rerankWithJinaApi } from "@/lib/retrieval/jina-reranker";
import type { EvidenceCandidate } from "@/lib/retrieval/types";

const candidates: EvidenceCandidate[] = [
  {
    id: "chunk_1",
    documentId: "doc_1",
    filename: "report.pdf",
    pageStart: 1,
    pageEnd: 1,
    displayPageStart: 1,
    displayPageEnd: 1,
    content: "收入为人民币7,518亿元。",
    quote: "收入为人民币7,518亿元",
    score: 0.4,
  },
  {
    id: "chunk_2",
    documentId: "doc_1",
    filename: "report.pdf",
    pageStart: 2,
    pageEnd: 2,
    displayPageStart: 2,
    displayPageEnd: 2,
    content: "目录",
    quote: "目录",
    score: 0.2,
  },
];

describe("Jina reranker", () => {
  it("calls the Jina rerank API and maps result indexes back to candidate ids", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          { index: 0, relevance_score: 0.91 },
          { index: 1, relevance_score: 0.12 },
        ],
      }),
    });

    const scores = await rerankWithJinaApi("总收入是多少？", candidates, {
      apiKey: "jina-key",
      model: "jina-reranker-v3",
      fetcher,
    });

    expect(fetcher).toHaveBeenCalledWith(
      "https://api.jina.ai/v1/rerank",
      expect.objectContaining({
        method: "POST",
        headers: {
          authorization: "Bearer jina-key",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "jina-reranker-v3",
          query: "总收入是多少？",
          documents: ["收入为人民币7,518亿元。", "目录"],
          top_n: 2,
          return_documents: false,
        }),
      }),
    );
    expect(scores).toEqual([
      { id: "chunk_1", relevance: 0.91, canAnswer: true },
      { id: "chunk_2", relevance: 0.12, canAnswer: true },
    ]);
  });

  it("does not call Jina when there are no candidates", async () => {
    const fetcher = vi.fn();

    await expect(
      rerankWithJinaApi("总收入是多少？", [], {
        apiKey: "jina-key",
        model: "jina-reranker-v3",
        fetcher,
      }),
    ).resolves.toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("surfaces Jina API errors with response details", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "Unauthorized",
    });

    await expect(
      rerankWithJinaApi("总收入是多少？", candidates, {
        apiKey: "bad-key",
        model: "jina-reranker-v3",
        fetcher,
      }),
    ).rejects.toThrow("Jina rerank request failed with status 401: Unauthorized");
  });
});
