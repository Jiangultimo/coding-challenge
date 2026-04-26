import { describe, expect, it } from "vitest";
import {
  PDFJS_ASSET_PATHS,
  calculateCanvasRenderMetrics,
  clampPdfPage,
  clampPdfZoom,
  createPdfFileUrl,
  getPdfCanvasClassName,
  getPdfPreviewSurfaceClassName,
  getSinglePreviewPage,
  nextPdfZoom,
} from "@/features/documents/pdf-preview";

describe("PDF preview", () => {
  it("loads the full PDF file through pdf.js without iframe page fragments", () => {
    expect(createPdfFileUrl("doc_1")).toBe("/api/v1/documents/doc_1/file");
  });

  it("clamps page navigation to the available page range", () => {
    expect(clampPdfPage(0, 10)).toBe(1);
    expect(clampPdfPage(99, 10)).toBe(10);
    expect(clampPdfPage(3, 0)).toBe(1);
  });

  it("renders only the current page in the preview surface", () => {
    expect(getSinglePreviewPage(4, 10)).toEqual([4]);
    expect(getSinglePreviewPage(44, 10)).toEqual([10]);
  });

  it("uses local pdf.js assets so Chinese CMaps and standard fonts are available", () => {
    expect(PDFJS_ASSET_PATHS.cMapUrl).toBe("/pdfjs/cmaps/");
    expect(PDFJS_ASSET_PATHS.standardFontDataUrl).toBe("/pdfjs/standard_fonts/");
  });

  it("renders canvas backing pixels at device pixel ratio while preserving css size", () => {
    expect(calculateCanvasRenderMetrics({ width: 720, height: 960 }, 2)).toEqual({
      canvasWidth: 1440,
      canvasHeight: 1920,
      cssWidth: 720,
      cssHeight: 960,
      outputScale: 2,
    });
  });

  it("lets the rendered canvas keep its css size instead of being resampled by containment styles", () => {
    expect(getPdfPreviewSurfaceClassName()).toContain("overflow-auto");
    expect(getPdfCanvasClassName()).not.toContain("max-h-full");
    expect(getPdfCanvasClassName()).not.toContain("max-w-full");
    expect(getPdfCanvasClassName()).not.toContain("object-contain");
  });

  it("clamps pdf zoom and changes it in bounded button steps", () => {
    expect(clampPdfZoom(0.1)).toBe(0.5);
    expect(clampPdfZoom(3)).toBe(2);
    expect(nextPdfZoom(1, "in")).toBe(1.25);
    expect(nextPdfZoom(1, "out")).toBe(0.75);
    expect(nextPdfZoom(2, "in")).toBe(2);
    expect(nextPdfZoom(0.5, "out")).toBe(0.5);
  });
});
