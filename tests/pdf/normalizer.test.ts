import { describe, expect, it } from "vitest";
import { normalizePageText } from "@/lib/pdf/normalizer";

describe("normalizePageText", () => {
  it("normalizes unicode, whitespace, control characters, and Chinese line breaks", () => {
    const input = "腾\u0000讯  2025\n年度报告\n收入为人民币  6,604  亿元\r\nAI\n战略";

    expect(normalizePageText(input)).toBe("腾讯 2025 年度报告 收入为人民币 6,604 亿元 AI 战略");
  });

  it("keeps meaningful new sections separated by spaces", () => {
    const input = "主要业务板块\n\n增值服务\n营销服务";

    expect(normalizePageText(input)).toBe("主要业务板块 增值服务 营销服务");
  });

  it("preserves markdown table line structure from document parsers", () => {
    const input = "# 财务数据\r\n\r\n| 项目 | 2025 |\r\n| --- | --- |\r\n| 收入 | 6,604亿元 |";

    expect(normalizePageText(input)).toBe(
      "# 财务数据\n\n| 项目 | 2025 |\n| --- | --- |\n| 收入 | 6,604亿元 |",
    );
  });
});
