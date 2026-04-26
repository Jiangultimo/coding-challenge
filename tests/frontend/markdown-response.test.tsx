import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Response } from "@/components/ai-elements/response";
import { MarkdownContent, parseMarkdownBlocks } from "@/components/ai-elements/markdown-content";

describe("markdown response rendering", () => {
  it("parses markdown tables into structured blocks", () => {
    expect(
      parseMarkdownBlocks([
        "| 业务 | 收入 |",
        "| --- | ---: |",
        "| 增值服务 | 369,281 |",
        "| 营销服务 | 144,973 |",
      ].join("\n")),
    ).toEqual([
      {
        type: "table",
        headers: ["业务", "收入"],
        rows: [
          ["增值服务", "369,281"],
          ["营销服务", "144,973"],
        ],
      },
    ]);
  });

  it("renders markdown tables as table elements without injecting html", () => {
    const html = renderToStaticMarkup(
      <MarkdownContent
        content={[
          "| 业务 | 收入 |",
          "| --- | ---: |",
          "| 增值服务 | <script>alert(1)</script> |",
        ].join("\n")}
      />,
    );

    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  it("renders citations as numbered filename-page chips without long quotes", () => {
    const html = renderToStaticMarkup(
      <Response
        answer="收入为人民币7,518亿元。"
        citations={[
          {
            documentId: "doc_1",
            filename: "tencent-annual-report.pdf",
            page: 7,
            physicalPage: 8,
            quote: "这是一段很长的引用内容，不应该在紧凑引用来源中完整展示。",
          },
        ]}
      />,
    );

    expect(html).toContain("1");
    expect(html).toContain("tencent annual report.pdf");
    expect(html).toContain("p.7");
    expect(html).not.toContain("来源");
    expect(html).not.toContain("这是一段很长的引用内容");
  });

  it("uses page context instead of exposing internal document ids", () => {
    const html = renderToStaticMarkup(
      <Response
        answer="收入为人民币7,518亿元。"
        citations={[
          {
            documentId: "doc_internal_123",
            filename: "文档",
            page: 7,
            physicalPage: 8,
            quote: "收入为人民币7,518亿元",
          },
        ]}
      />,
    );

    expect(html).toContain("文档");
    expect(html).toContain("p.7");
    expect(html).not.toContain("doc_internal_123");
  });
});
