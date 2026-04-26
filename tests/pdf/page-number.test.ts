import { describe, expect, it } from "vitest";
import { extractDisplayPageNumber } from "@/lib/pdf/page-number";

describe("extractDisplayPageNumber", () => {
  it("uses the annual report footer number at the beginning of the footer", () => {
    expect(
      extractDisplayPageNumber(
        [
          "管理层讨论与分析",
          "本集团收入保持增长。",
          "2 騰 訊 控 股 有 限 公 司",
        ].join("\n"),
        3,
      ),
    ).toBe(2);
  });

  it("uses the annual report footer number at the end of the footer", () => {
    expect(
      extractDisplayPageNumber(
        [
          "董事会报告",
          "本页包含若干财务指标。",
          "二 零 二 五 年 年 報\t3",
        ].join("\n"),
        4,
      ),
    ).toBe(3);
  });

  it("falls back to the physical page when no footer page number is found", () => {
    expect(extractDisplayPageNumber("目录\n公司资料\n财务摘要", 1)).toBe(1);
  });
});
