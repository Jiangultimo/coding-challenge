import { describe, expect, it } from "vitest";
import { documentListStateText, isDocumentListLoading } from "@/features/documents/document-list";
import { pdfPreviewMessage, shouldShowPdfPreviewLoading } from "@/features/documents/pdf-preview";
import type { DocumentSummary } from "@/lib/types";

function documentSummary(status: DocumentSummary["status"]): DocumentSummary {
  return {
    id: `doc_${status}`,
    filename: `${status}.pdf`,
    status,
    pageCount: status === "ready" ? 10 : null,
    createdAt: "2026-04-25T00:00:00.000Z",
    updatedAt: "2026-04-25T00:00:00.000Z",
  };
}

describe("loading states", () => {
  it("shows top document loading while the initial documents request is pending", () => {
    expect(isDocumentListLoading({ isLoading: true, document: undefined })).toBe(true);
    expect(documentListStateText({ isLoading: true, document: undefined })).toBe("正在加载文档...");
  });

  it("keeps top document loading visible while an unfinished document is polling", () => {
    expect(isDocumentListLoading({ isLoading: false, document: documentSummary("processing") })).toBe(true);
    expect(documentListStateText({ isLoading: false, document: documentSummary("processing") })).toBe("正在解析文档...");
    expect(documentListStateText({ isLoading: false, document: documentSummary("uploaded") })).toBe("正在解析文档...");
  });

  it("marks PDF preview as loading while the document is parsing or the ready PDF is opening", () => {
    expect(shouldShowPdfPreviewLoading(documentSummary("processing"), null, false)).toBe(true);
    expect(shouldShowPdfPreviewLoading(documentSummary("ready"), "/api/v1/documents/doc_ready/file", false)).toBe(true);
    expect(pdfPreviewMessage(documentSummary("uploaded"), null, false)).toBe("PDF 正在解析...");
  });
});
