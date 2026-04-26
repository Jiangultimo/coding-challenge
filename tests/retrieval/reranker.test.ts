import { describe, expect, it, vi } from "vitest";
import { rerankEvidence } from "@/lib/retrieval/reranker";

describe("reranker", () => {
  it("keeps answerable evidence ordered by relevance", async () => {
    const ranked = await rerankEvidence(
      "总收入是多少？",
      [
        {
          id: "a",
          documentId: "doc",
          filename: "report.pdf",
          pageStart: 1,
          pageEnd: 1,
          displayPageStart: 1,
          displayPageEnd: 1,
          content: "收入",
          quote: "收入",
          score: 0.2,
        },
        {
          id: "b",
          documentId: "doc",
          filename: "report.pdf",
          pageStart: 2,
          pageEnd: 2,
          displayPageStart: 2,
          displayPageEnd: 2,
          content: "风险",
          quote: "风险",
          score: 0.9,
        },
      ],
      vi.fn().mockResolvedValue([
        { id: "a", relevance: 0.95, canAnswer: true },
        { id: "b", relevance: 0.1, canAnswer: false },
      ]),
    );

    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ id: "a", score: 0.95 });
  });

  it("requires stronger Jina scores unless the candidate is close to the best result", async () => {
    const ranked = await rerankEvidence(
      "总收入是多少？",
      [createCandidate("weak", 1), createCandidate("strong", 2)],
      vi.fn().mockResolvedValue([
        { id: "weak", relevance: 0.31, canAnswer: true },
        { id: "strong", relevance: 0.52, canAnswer: true },
      ]),
    );

    expect(ranked.map((candidate) => candidate.id)).toEqual(["strong"]);
  });

  it("keeps candidates within seventy percent of the strongest Jina score", async () => {
    const ranked = await rerankEvidence(
      "总收入是多少？",
      [createCandidate("best", 1), createCandidate("close", 2), createCandidate("far", 3)],
      vi.fn().mockResolvedValue([
        { id: "best", relevance: 0.52, canAnswer: true },
        { id: "close", relevance: 0.37, canAnswer: true },
        { id: "far", relevance: 0.18, canAnswer: true },
      ]),
    );

    expect(ranked.map((candidate) => candidate.id)).toEqual(["best", "close"]);
  });

  it("keeps at most six strongest reranked evidence chunks", async () => {
    const candidates = Array.from({ length: 8 }, (_, index) => createCandidate(`chunk_${index + 1}`, index + 1));

    const ranked = await rerankEvidence(
      "总收入是多少？",
      candidates,
      vi.fn().mockResolvedValue(
        candidates.map((candidate, index) => ({
          id: candidate.id,
          relevance: 0.95 - index * 0.02,
          canAnswer: true,
        })),
      ),
    );

    expect(ranked.map((candidate) => candidate.id)).toEqual([
      "chunk_1",
      "chunk_2",
      "chunk_3",
      "chunk_4",
      "chunk_5",
      "chunk_6",
    ]);
  });

  it("keeps up to ten reranked evidence chunks for broad synthesis questions", async () => {
    const candidates = Array.from({ length: 12 }, (_, index) => createCandidate(`chunk_${index + 1}`, index + 1));

    const ranked = await rerankEvidence(
      "请总结腾讯2025年各业务板块表现并整理成表格",
      candidates,
      vi.fn().mockResolvedValue(
        candidates.map((candidate, index) => ({
          id: candidate.id,
          relevance: 0.95 - index * 0.02,
          canAnswer: true,
        })),
      ),
    );

    expect(ranked.map((candidate) => candidate.id)).toEqual([
      "chunk_1",
      "chunk_2",
      "chunk_3",
      "chunk_4",
      "chunk_5",
      "chunk_6",
      "chunk_7",
      "chunk_8",
      "chunk_9",
      "chunk_10",
    ]);
  });
});

function createCandidate(id: string, page: number) {
  return {
    id,
    documentId: "doc",
    filename: "report.pdf",
    pageStart: page,
    pageEnd: page,
    displayPageStart: page,
    displayPageEnd: page,
    content: `${id} 内容`,
    quote: `${id} 内容`,
    score: 0.5,
  };
}
