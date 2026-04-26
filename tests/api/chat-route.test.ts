import { describe, expect, it } from "vitest";
import { retrieveChatCandidates, resolveVectorEvidence, parseChatRequest } from "@/app/api/v1/chat/route";

describe("chat route helpers", () => {
  it("validates chat request body", () => {
    const parsed = parseChatRequest({
      question: "腾讯2025年的总收入是多少？",
      documentIds: ["doc_1"],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects empty questions", () => {
    const parsed = parseChatRequest({ question: "" });

    expect(parsed.success).toBe(false);
  });

  it("uses Qdrant payload chunks before falling back to database chunks", async () => {
    const chunks = await resolveVectorEvidence(
      [
        {
          id: "chunk_payload",
          documentId: "doc_1",
          filename: "report.pdf",
          pageStart: 1,
          pageEnd: 2,
          displayPageStart: 10,
          displayPageEnd: 11,
          content: "Qdrant payload chunk",
          quote: "Qdrant payload",
          score: 0.92,
        },
        { id: "chunk_legacy", score: 0.81 },
      ],
      async (ids) => {
        expect(ids).toEqual(["chunk_legacy"]);
        return [
          {
            id: "chunk_legacy",
            documentId: "doc_1",
            filename: "report.pdf",
            pageStart: 3,
            pageEnd: 3,
            displayPageStart: 12,
            displayPageEnd: 12,
            content: "PG fallback chunk",
            quote: "PG fallback",
            score: 0,
          },
        ];
      },
    );

    expect(chunks).toEqual([
      {
        id: "chunk_payload",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 2,
        displayPageStart: 10,
        displayPageEnd: 11,
        content: "Qdrant payload chunk",
        quote: "Qdrant payload",
        score: 0.92,
      },
      {
        id: "chunk_legacy",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 3,
        pageEnd: 3,
        displayPageStart: 12,
        displayPageEnd: 12,
        content: "PG fallback chunk",
        quote: "PG fallback",
        score: 0.81,
      },
    ]);
  });

  it("falls back to keyword candidates when vector search fails", async () => {
    const candidates = await retrieveChatCandidates("收入是多少？", ["doc_1"], {
      embedQuery: async () => [0.1, 0.2],
      vectorSearch: async () => {
        throw new Error("Qdrant unavailable");
      },
      keywordSearch: async () => [
        {
          id: "chunk_keyword",
          documentId: "doc_1",
          filename: "report.pdf",
          pageStart: 1,
          pageEnd: 1,
          displayPageStart: 1,
          displayPageEnd: 1,
          content: "收入为 100 元",
          quote: "收入为 100 元",
          score: 0.5,
        },
      ],
    });

    expect(candidates).toEqual([
      {
        id: "chunk_keyword",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "收入为 100 元",
        quote: "收入为 100 元",
        score: expect.any(Number),
      },
    ]);
  });
});
