import { describe, expect, it, vi } from "vitest";
import { answerQuestion } from "@/lib/retrieval/answerer";

const evidence = [
  {
    id: "chunk_1",
    documentId: "doc_1",
    filename: "腾讯2025年度报告.pdf",
    pageStart: 42,
    pageEnd: 42,
    displayPageStart: 41,
    displayPageEnd: 41,
    content: "收入为人民币6,604亿元",
    quote: "收入为人民币6,604亿元",
    score: 0.92,
  },
];

describe("answerer", () => {
  it("refuses when evidence is empty", async () => {
    const answer = await answerQuestion("苹果公司的CEO是谁？", [], vi.fn());

    expect(answer.supported).toBe(false);
    expect(answer.citations).toEqual([]);
    expect(answer.answer).toContain("未在文档中找到答案");
  });

  it("preserves citations from grounded model output", async () => {
    const answer = await answerQuestion(
      "腾讯2025年的总收入是多少？",
      evidence,
      vi.fn().mockResolvedValue({
        answer: "腾讯2025年的总收入为人民币6,604亿元。",
        citationIds: ["chunk_1"],
      }),
    );

    expect(answer.supported).toBe(true);
    expect(answer.citations).toEqual([
      {
        documentId: "doc_1",
        filename: "腾讯2025年度报告.pdf",
        page: 41,
        physicalPage: 42,
        quote: "收入为人民币6,604亿元",
      },
    ]);
  });

  it("does not expose internal document ids as citation filenames", async () => {
    const answer = await answerQuestion(
      "收入是多少？",
      [
        {
          id: "chunk_without_filename",
          documentId: "doc_internal_123",
          pageStart: 8,
          pageEnd: 8,
          displayPageStart: 7,
          displayPageEnd: 7,
          content: "收入为人民币7,518亿元",
          quote: "收入为人民币7,518亿元",
          score: 0.9,
        },
      ],
      vi.fn().mockResolvedValue({
        answer: "收入为人民币7,518亿元。",
        citationIds: ["chunk_without_filename"],
      }),
    );

    expect(answer.citations[0].filename).toBe("文档");
    expect(answer.citations[0].filename).not.toContain("doc_internal_123");
  });
});
