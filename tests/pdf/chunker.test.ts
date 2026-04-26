import { describe, expect, it } from "vitest";
import { chunkPages } from "@/lib/pdf/chunker";

describe("chunkPages", () => {
  it("creates page chunks plus semantic retrieval chunks for each non-empty page", () => {
    const chunks = chunkPages([
      { pageNumber: 1, displayPageNumber: 1, text: "第一页内容" },
      { pageNumber: 2, displayPageNumber: 10, text: "第二页收入为人民币6,604亿元" },
      { pageNumber: 3, displayPageNumber: 11, text: "   " },
    ]);
    const pageChunks = chunks.filter((chunk) => chunk.metadata?.chunkingStrategy === "page");
    const semanticChunks = chunks.filter((chunk) => chunk.metadata?.chunkingStrategy === "semantic");

    expect(pageChunks).toHaveLength(2);
    expect(semanticChunks).toHaveLength(2);
    expect(pageChunks[0]).toMatchObject({
      documentId: "",
      pageStart: 1,
      pageEnd: 1,
      displayPageStart: 1,
      displayPageEnd: 1,
      quote: "第一页内容",
      tokenCount: expect.any(Number),
      metadata: {
        chunkingStrategy: "page",
        primaryPageNumber: 1,
        primaryDisplayPageNumber: 1,
        overlapBeforeChars: 0,
      },
    });
    expect(pageChunks[0].content).toContain("第一页内容");
    expect(pageChunks[0].content).toContain("第二页收入为人民币6,604亿元");
    expect(pageChunks[1]).toMatchObject({
      pageStart: 2,
      pageEnd: 2,
      displayPageStart: 10,
      displayPageEnd: 10,
      metadata: {
        chunkingStrategy: "page",
        primaryPageNumber: 2,
        primaryDisplayPageNumber: 10,
      },
    });
    expect(semanticChunks[0]).toMatchObject({
      pageStart: 1,
      displayPageStart: 1,
      content: "第一页内容",
      metadata: {
        chunkingStrategy: "semantic",
        blockType: "text",
        primaryPageNumber: 1,
      },
    });
  });

  it("adds bounded neighboring page overlap around the current page", () => {
    const chunks = chunkPages(
      [
        { pageNumber: 1, displayPageNumber: 1, text: `${"A".repeat(500)} PAGE_ONE_CORE` },
        { pageNumber: 2, displayPageNumber: 2, text: `PAGE_TWO_CORE ${"B".repeat(500)}` },
        { pageNumber: 3, displayPageNumber: 3, text: `PAGE_THREE_CORE ${"C".repeat(500)}` },
      ],
      { overlap: 220 },
    );

    const pageChunks = chunks.filter((chunk) => chunk.metadata?.chunkingStrategy === "page");

    expect(pageChunks).toHaveLength(3);
    expect(pageChunks[0].content).toContain("PAGE_ONE_CORE");
    expect(pageChunks[0].content).toContain("PAGE_TWO_CORE");
    expect(pageChunks[0].content).not.toContain("PAGE_THREE_CORE");
    expect(pageChunks[0].metadata).toMatchObject({
      overlapBeforeChars: 0,
      overlapAfterChars: 220,
    });

    expect(pageChunks[1].content).toContain("PAGE_ONE_CORE");
    expect(pageChunks[1].content).toContain("PAGE_TWO_CORE");
    expect(pageChunks[1].content).toContain("PAGE_THREE_CORE");
    expect(pageChunks[1].metadata).toMatchObject({
      overlapBeforeChars: 220,
      overlapAfterChars: 220,
    });
  });

  it("clamps overlap to the supported 200 to 500 character range", () => {
    const pages = [
      { pageNumber: 1, displayPageNumber: 1, text: "A".repeat(700) },
      { pageNumber: 2, displayPageNumber: 2, text: "B".repeat(700) },
    ];

    const firstPageChunk = (chunks: ReturnType<typeof chunkPages>) =>
      chunks.find((chunk) => chunk.metadata?.chunkingStrategy === "page");

    expect(firstPageChunk(chunkPages(pages, { overlap: 50 }))?.metadata).toMatchObject({ overlapAfterChars: 200 });
    expect(firstPageChunk(chunkPages(pages, { overlap: 800 }))?.metadata).toMatchObject({ overlapAfterChars: 500 });
    expect(firstPageChunk(chunkPages(pages))?.metadata).toMatchObject({ overlapAfterChars: 300 });
  });

  it("keeps table-like content inside semantic retrieval chunks without creating table chunks", () => {
    const chunks = chunkPages([
      {
        pageNumber: 5,
        displayPageNumber: 4,
        text: [
          "财务摘要",
          "以下为主要业务表现。",
          "项目\t二零二五年\t二零二四年",
          "收入\t751,766\t660,257",
          "毛利\t422,593\t349,246",
          "管理层讨论继续展开。",
        ].join("\n"),
      },
    ]);
    const tableChunks = chunks.filter((chunk) => chunk.metadata?.chunkingStrategy === "table");
    const semanticChunks = chunks.filter((chunk) => chunk.metadata?.chunkingStrategy === "semantic");

    expect(tableChunks).toHaveLength(0);
    expect(semanticChunks).toHaveLength(1);
    expect(semanticChunks[0]).toMatchObject({
      pageStart: 5,
      displayPageStart: 4,
      metadata: {
        chunkingStrategy: "semantic",
        blockType: "text",
        primaryPageNumber: 5,
      },
    });
    expect(semanticChunks[0].content).toContain("财务摘要");
    expect(semanticChunks[0].content).toContain("项目\t二零二五年\t二零二四年");
    expect(semanticChunks[0].content).toContain("收入\t751,766\t660,257");
    expect(semanticChunks[0].content).toContain("管理层讨论继续展开。");
  });
});
