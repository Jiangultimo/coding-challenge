import { describe, expect, it } from "vitest";
import { chunkPages, parsePagesMarkdown, renderChunksMarkdown, renderPagesMarkdown } from "@/scripts/pdf-tools.mjs";

describe("PDF markdown tools", () => {
  it("renders and parses extracted page markdown", () => {
    const markdown = renderPagesMarkdown("report.pdf", [
      { pageNumber: 1, displayPageNumber: 1, text: "第一页内容" },
      { pageNumber: 2, displayPageNumber: 3, text: "第二页内容" },
    ]);

    expect(markdown).toContain("# Extracted PDF Text: report.pdf");
    expect(markdown).toContain("## Page 2 (display page 3)");
    expect(parsePagesMarkdown(markdown)).toEqual([
      { pageNumber: 1, displayPageNumber: 1, text: "第一页内容" },
      { pageNumber: 2, displayPageNumber: 3, text: "第二页内容" },
    ]);
  });

  it("renders chunks separated by an explicit delimiter", () => {
    const chunks = chunkPages(
      [
        {
          pageNumber: 1,
          displayPageNumber: 1,
          text: "公司資料 董事 提名委員會 香港主要營業地點 ".repeat(10),
        },
        {
          pageNumber: 2,
          displayPageNumber: 2,
          text: "主席報告 本人欣然向各股東提呈年度報告。".repeat(10),
        },
      ],
      { overlap: 200 },
    );
    const markdown = renderChunksMarkdown("extracted.md", chunks);

    expect(chunks.length).toBeGreaterThan(1);
    expect(markdown).toContain("---CHUNK---");
    expect(markdown).toContain("<!-- CHUNK 1");
    expect(markdown).toContain("chars ");
  });

  it("creates page chunks with bounded overlap context alongside retrieval chunks", () => {
    const chunks = chunkPages(
      [
        {
          pageNumber: 1,
          displayPageNumber: 1,
          text: `${"A".repeat(500)} 第一页主体`,
        },
        {
          pageNumber: 2,
          displayPageNumber: 10,
          text: `第二页主体 ${"B".repeat(500)}`,
        },
      ],
      { overlap: 220 },
    );
    const pageChunks = chunks.filter((chunk) => chunk.metadata.chunkingStrategy === "page");

    expect(pageChunks).toHaveLength(2);
    expect(pageChunks[0].pageStart).toBe(1);
    expect(pageChunks[0].pageEnd).toBe(1);
    expect(pageChunks[0].content).toContain("第一页主体");
    expect(pageChunks[0].content).toContain("第二页主体");
    expect(pageChunks[0].metadata).toMatchObject({
      chunkingStrategy: "page",
      overlapAfterChars: 220,
    });
    expect(pageChunks[1].displayPageStart).toBe(10);
  });
});
