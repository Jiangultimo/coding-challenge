import { describe, expect, it, vi } from "vitest";
import { fuseCandidates, retrieveEvidence } from "@/lib/retrieval/retriever";

describe("retriever", () => {
  it("fuses vector and keyword candidates with reciprocal rank fusion", () => {
    const candidates = fuseCandidates(
      [
        {
          id: "vector-only",
          documentId: "doc",
          pageStart: 1,
          pageEnd: 1,
          displayPageStart: 1,
          displayPageEnd: 1,
          content: "A",
          quote: "A",
          score: 0.9,
        },
        {
          id: "both",
          documentId: "doc",
          pageStart: 2,
          pageEnd: 2,
          displayPageStart: 2,
          displayPageEnd: 2,
          content: "B",
          quote: "B",
          score: 0.8,
        },
      ],
      [
        {
          id: "keyword-only",
          documentId: "doc",
          pageStart: 3,
          pageEnd: 3,
          displayPageStart: 3,
          displayPageEnd: 3,
          content: "C",
          quote: "C",
          score: 0.95,
        },
        {
          id: "both",
          documentId: "doc",
          pageStart: 2,
          pageEnd: 2,
          displayPageStart: 2,
          displayPageEnd: 2,
          content: "B",
          quote: "B",
          score: 0.7,
        },
      ],
      10,
    );

    expect(candidates.map((candidate) => candidate.id)).toEqual(["both", "vector-only", "keyword-only"]);
  });

  it("limits fused candidates before rerank", () => {
    const vectorCandidates = Array.from({ length: 12 }, (_, index) => ({
      id: `v-${index}`,
      documentId: "doc",
      pageStart: 1,
      pageEnd: 1,
      displayPageStart: 1,
      displayPageEnd: 1,
      content: "A",
      quote: "A",
      score: 1 - index / 100,
    }));

    const candidates = fuseCandidates(vectorCandidates, [], 10);

    expect(candidates).toHaveLength(10);
  });

  it("caps mixed recall candidates to twenty before rerank", async () => {
    const vectorSearch = vi.fn().mockResolvedValue(Array.from({ length: 20 }, (_, index) => createCandidate(`v-${index}`)));
    const keywordSearch = vi.fn().mockResolvedValue(Array.from({ length: 6 }, (_, index) => createCandidate(`k-${index}`)));

    const candidates = await retrieveEvidence("总收入是多少？", ["doc_1"], {
      embedQuery: vi.fn().mockResolvedValue([0.1, 0.2]),
      vectorSearch,
      keywordSearch,
    });

    expect(candidates).toHaveLength(20);
  });

  it("embeds the question and uses keyword search as a small supplemental recall source", async () => {
    const vectorSearch = vi.fn().mockResolvedValue([
      {
        id: "a",
        documentId: "doc_1",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "收入",
        quote: "收入",
        score: 0.8,
      },
    ]);
    const keywordSearch = vi.fn().mockResolvedValue([
      {
        id: "keyword-noise",
        documentId: "doc_1",
        pageStart: 2,
        pageEnd: 2,
        displayPageStart: 2,
        displayPageEnd: 2,
        content: "目录",
        quote: "目录",
        score: 0.9,
      },
    ]);
    const result = await retrieveEvidence("总收入是多少？", ["doc_1"], {
      embedQuery: vi.fn().mockResolvedValue([0.1, 0.2]),
      vectorSearch,
      keywordSearch,
    });

    expect(vectorSearch).toHaveBeenCalledWith([0.1, 0.2], ["doc_1"], 20);
    expect(keywordSearch).toHaveBeenCalledWith("总收入是多少？", ["doc_1"], 6);
    expect(result.map((candidate) => candidate.id)).toEqual(["a", "keyword-noise"]);
  });
});

function createCandidate(id: string) {
  return {
    id,
    documentId: "doc_1",
    pageStart: 1,
    pageEnd: 1,
    displayPageStart: 1,
    displayPageEnd: 1,
    content: id,
    quote: id,
    score: 0.8,
  };
}
