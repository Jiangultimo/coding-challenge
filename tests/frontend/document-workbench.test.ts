import { describe, expect, it } from "vitest";
import { resolveCitationPreviewPage, resolvePreviewPage } from "@/features/workbench/document-workbench";

describe("document workbench preview state", () => {
  it("keeps the cited page for the active document", () => {
    expect(resolvePreviewPage("doc_1", { documentId: "doc_1", page: 3 })).toBe(3);
  });

  it("resets to the first page when the active document changes", () => {
    expect(resolvePreviewPage("doc_2", { documentId: "doc_1", page: 3 })).toBe(1);
  });

  it("uses physical citation pages for PDF preview jumps", () => {
    expect(
      resolveCitationPreviewPage({
        documentId: "doc_1",
        filename: "report.pdf",
        page: 2,
        physicalPage: 3,
        quote: "收入增长",
      }),
    ).toBe(3);
  });
});
