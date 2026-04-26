import { describe, expect, it } from "vitest";
import {
  createStoragePath,
  isPdfFile,
  mapUploadStartedResponse,
  validateUploadFile,
} from "@/app/api/v1/documents/route";
import {
  appendPdfPageFragment,
  createDocumentFileRedirectUrl,
  getRequestOrigin,
} from "@/app/api/v1/documents/[id]/file/route";

describe("documents route helpers", () => {
  it("accepts PDF file names and content types", () => {
    expect(isPdfFile({ name: "腾讯2025年度报告.pdf", type: "application/pdf" })).toBe(true);
  });

  it("rejects non-PDF upload files", () => {
    const result = validateUploadFile({ name: "notes.txt", type: "text/plain", size: 10 });

    expect(result).toEqual({
      ok: false,
      error: {
        field: "file",
        message: "Only PDF files are supported",
        code: "invalid_file_type",
      },
    });
  });

  it("creates an ASCII-only storage path for non-ASCII filenames", () => {
    const path = createStoragePath("doc_1", "腾讯2025年度报告.pdf");

    expect(path).toBe("doc_1/2025.pdf");
    expect(path).toMatch(/^[\w./-]+$/);
  });

  it("returns immediately after upload starts asynchronous ingestion", async () => {
    const response = mapUploadStartedResponse(
      {
        id: "doc_1",
        filename: "report.pdf",
        storagePath: "doc_1/report.pdf",
        status: "processing",
        pageCount: null,
        contentHash: "hash",
        errorMessage: null,
        createdAt: "2026-04-24T00:00:00.000Z",
        updatedAt: "2026-04-24T00:00:00.000Z",
      },
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe("/api/v1/documents/doc_1");
    expect(body.data.status).toBe("processing");
    expect(body.data.errorMessage).toBeNull();
  });

  it("adds a PDF page fragment to signed file URLs", () => {
    expect(appendPdfPageFragment("https://example.com/report.pdf?token=abc", "3")).toBe(
      "https://example.com/report.pdf?token=abc#page=3",
    );
    expect(appendPdfPageFragment("https://example.com/report.pdf?token=abc", "0")).toBe(
      "https://example.com/report.pdf?token=abc",
    );
  });

  it("creates an absolute redirect URL for local PDF previews", () => {
    expect(
      createDocumentFileRedirectUrl(
        new Request("http://localhost:3000/api/v1/documents/doc_1/file?page=2"),
        "/api/v1/documents/file?path=doc_1%2Freport.pdf",
        "2",
      ),
    ).toBe("http://localhost:3000/api/v1/documents/file?path=doc_1%2Freport.pdf#page=2");
  });

  it("uses the external host header when Next.js sees the container bind address", () => {
    const request = new Request("http://0.0.0.0:3000/api/v1/documents/doc_1/file?page=2", {
      headers: {
        host: "localhost:3000",
      },
    });

    expect(getRequestOrigin(request)).toBe("http://localhost:3000");
    expect(createDocumentFileRedirectUrl(request, "/api/v1/documents/file?path=doc_1%2Freport.pdf", "2")).toBe(
      "http://localhost:3000/api/v1/documents/file?path=doc_1%2Freport.pdf#page=2",
    );
  });
});
