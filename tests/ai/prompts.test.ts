import { describe, expect, it } from "vitest";
import { describeLlmError } from "@/lib/ai/openai-compatible";
import { buildAnswerPrompt, buildRerankPrompt } from "@/lib/ai/prompts";

describe("RAG prompts", () => {
  it("requires answer generation to only use supplied evidence and cite pages", () => {
    const prompt = buildAnswerPrompt("腾讯2025年的总收入是多少？", [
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
        score: 0.9,
      },
    ]);

    expect(prompt).toContain("只能使用下方证据");
    expect(prompt).toContain("不得使用模型先验知识");
    expect(prompt).toContain("未在文档中找到答案");
    expect(prompt).toContain("页码: 41");
  });

  it("requires answer generation to synthesize evidence instead of only pointing to pages", () => {
    const prompt = buildAnswerPrompt("腾讯2025年的总收入和增长原因是什么？", [
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "腾讯2025年度报告.pdf",
        pageStart: 42,
        pageEnd: 42,
        displayPageStart: 41,
        displayPageEnd: 41,
        content: "收入同比增长14%至人民币7,518亿元，主要由于增值服务、营销服务、金融科技及企业服务增长。",
        quote: "收入同比增长14%至人民币7,518亿元",
        score: 0.9,
      },
    ]);

    expect(prompt).toContain("不要只回答“在第几页”");
    expect(prompt).toContain("必须先基于证据正文组织答案");
    expect(prompt).toContain("页码只能作为出处");
  });

  it("asks for markdown tables when the user explicitly requests a table", () => {
    const prompt = buildAnswerPrompt("请把腾讯2025年各业务收入整理成表格", [
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "腾讯2025年度报告.pdf",
        pageStart: 42,
        pageEnd: 42,
        displayPageStart: 41,
        displayPageEnd: 41,
        content: "增值服务 369,281；营销服务 144,973；金融科技及企业服务 229,435。",
        quote: "增值服务 369,281；营销服务 144,973",
        score: 0.9,
      },
    ]);

    expect(prompt).toContain("用户明确要求表格");
    expect(prompt).toContain("Markdown 表格");
    expect(prompt).toContain("|");
  });

  it("asks reranker for strict JSON scores", () => {
    const prompt = buildRerankPrompt("CEO是谁？", [
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "马化腾为公司主席兼首席执行官",
        quote: "马化腾为公司主席兼首席执行官",
        score: 0.5,
      },
    ]);

    expect(prompt).toContain("JSON");
    expect(prompt).toContain("relevance");
    expect(prompt).toContain("canAnswer");
    expect(prompt).toContain("必须能直接回答用户问题");
    expect(prompt).toContain("核心实体、指标、年份或条件");
    expect(prompt).toContain("只能提供背景");
  });

  it("describes LLM network errors without exposing secrets", () => {
    const message = describeLlmError(
      "embedding",
      new TypeError("fetch failed", { cause: { code: "UND_ERR_CONNECT_TIMEOUT" } }),
    );

    expect(message).toBe("LLM embedding request failed: UND_ERR_CONNECT_TIMEOUT");
  });
});
