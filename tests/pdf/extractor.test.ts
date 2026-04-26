import { describe, expect, it, vi } from "vitest";
import { extractPdfPages } from "@/lib/pdf/extractor";

const getDocument = vi.fn();

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  getDocument,
}));

describe("extractPdfPages", () => {
  it("configures pdfjs CMaps and standard fonts for Chinese PDFs", async () => {
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn().mockResolvedValue({
          getTextContent: vi.fn().mockResolvedValue({
            items: [{ str: "收入 751,766", transform: [1, 0, 0, 1, 0, 0] }],
          }),
        }),
      }),
    });

    const pages = await extractPdfPages(new Uint8Array([1, 2, 3]));

    expect(getDocument).toHaveBeenCalledWith({
      data: new Uint8Array([1, 2, 3]),
      cMapUrl: "node_modules/pdfjs-dist/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "node_modules/pdfjs-dist/standard_fonts/",
    });
    expect(pages).toEqual([{ pageNumber: 1, displayPageNumber: 1, text: "收入 751,766" }]);
  });

  it("preserves rows and column gaps for table-like PDF text", async () => {
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn().mockResolvedValue({
          getTextContent: vi.fn().mockResolvedValue({
            items: [
              { str: "二零二五年", transform: [1, 0, 0, 1, 100, 120] },
              { str: "二零二四年", transform: [1, 0, 0, 1, 180, 120] },
              { str: "收入", transform: [1, 0, 0, 1, 20, 90] },
              { str: "751,766", transform: [1, 0, 0, 1, 100, 90] },
              { str: "660,257", transform: [1, 0, 0, 1, 180, 90] },
              { str: "毛利", transform: [1, 0, 0, 1, 20, 70] },
              { str: "422,593", transform: [1, 0, 0, 1, 100, 70] },
              { str: "349,246", transform: [1, 0, 0, 1, 180, 70] },
            ],
          }),
        }),
      }),
    });

    const pages = await extractPdfPages(new Uint8Array([1, 2, 3]));

    expect(pages[0].text).toBe("二零二五年\t二零二四年\n收入\t751,766\t660,257\n毛利\t422,593\t349,246");
  });

  it("extracts display page numbers from PDF footer text before normalizing lines", async () => {
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn().mockResolvedValue({
          getTextContent: vi.fn().mockResolvedValue({
            items: [
              { str: "收入", transform: [1, 0, 0, 1, 20, 120] },
              { str: "751,766", transform: [1, 0, 0, 1, 80, 120] },
              { str: "二 零 二 五 年 年 報", transform: [1, 0, 0, 1, 20, 20] },
              { str: "3", transform: [1, 0, 0, 1, 180, 20] },
            ],
          }),
        }),
      }),
    });

    const pages = await extractPdfPages(new Uint8Array([1, 2, 3]));

    expect(pages[0]).toMatchObject({ pageNumber: 1, displayPageNumber: 3 });
  });

  it("logs document and page extraction metrics", async () => {
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      now: vi.fn().mockReturnValue(0),
    };
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn().mockResolvedValue({
          getTextContent: vi.fn().mockResolvedValue({
            items: [
              { str: "收入", transform: [1, 0, 0, 1, 20, 120] },
              { str: "751,766", transform: [1, 0, 0, 1, 80, 120] },
            ],
          }),
        }),
      }),
    });

    await extractPdfPages(new Uint8Array([1, 2, 3]), { filename: "report.pdf", logger });

    expect(logger.info).toHaveBeenCalledWith(
      "pdf.extract.started",
      expect.objectContaining({ filename: "report.pdf", byteLength: 3 }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "pdf.extract.page_completed",
      expect.objectContaining({
        filename: "report.pdf",
        pageNumber: 1,
        textItemCount: 2,
        rawTextLength: expect.any(Number),
        normalizedTextLength: expect.any(Number),
      }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "pdf.extract.completed",
      expect.objectContaining({ filename: "report.pdf", pageCount: 1 }),
    );
  });
});
