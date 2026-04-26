"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import type { DocumentSummary } from "@/lib/types";
import type { PDFDocumentProxy } from "pdfjs-dist/types/src/display/api";

export const PDFJS_ASSET_PATHS = {
  cMapUrl: "/pdfjs/cmaps/",
  standardFontDataUrl: "/pdfjs/standard_fonts/",
} as const;

const DEFAULT_ZOOM = 1;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;
const PDF_PREVIEW_SURFACE_CLASS_NAME =
  "flex min-h-0 flex-1 items-start justify-center overflow-auto bg-[var(--color-panel-muted)] p-3";
const PDF_PREVIEW_PAGE_CLASS_NAME = "flex min-h-full w-full flex-col items-center";
const PDF_CANVAS_CLASS_NAME = "mx-auto bg-white shadow-[0_12px_32px_rgba(0,0,0,0.16)]";

interface PdfPreviewProps {
  document: DocumentSummary | undefined;
  page: number;
  onPageChange(page: number): void;
}

interface PdfLoadState {
  fileUrl: string | null;
  document: PDFDocumentProxy | null;
  pageCount: number;
  message: string | null;
}

interface CanvasRenderMetrics {
  canvasWidth: number;
  canvasHeight: number;
  cssWidth: number;
  cssHeight: number;
  outputScale: number;
}

export function PdfPreview({ document, page, onPageChange }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRenderTokenRef = useRef(0);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [loadState, setLoadState] = useState<PdfLoadState>({
    fileUrl: null,
    document: null,
    pageCount: 0,
    message: null,
  });
  const canPreview = Boolean(document && document.status === "ready");
  const fileUrl = canPreview && document ? createPdfFileUrl(document.id) : null;
  const isActiveDocument = Boolean(fileUrl && loadState.fileUrl === fileUrl);
  const totalPages = (isActiveDocument ? loadState.pageCount : 0) || document?.pageCount || 0;
  const message = pdfPreviewMessage(document, fileUrl, isActiveDocument, loadState.message);
  const isPreviewLoading = shouldShowPdfPreviewLoading(document, fileUrl, isActiveDocument);
  const currentPage = clampPdfPage(page, totalPages);
  const previewPages = getSinglePreviewPage(currentPage, totalPages);

  useEffect(() => {
    if (!fileUrl) {
      activeRenderTokenRef.current += 1;
      return;
    }

    const renderToken = activeRenderTokenRef.current + 1;
    activeRenderTokenRef.current = renderToken;

    void loadPdfDocument(fileUrl, renderToken, activeRenderTokenRef, {
      onReady(pdfDocument) {
        setLoadState({ fileUrl, document: pdfDocument, pageCount: pdfDocument.numPages, message: null });
      },
      onError() {
        setLoadState({ fileUrl, document: null, pageCount: 0, message: "PDF 预览加载失败，请稍后重试。" });
      },
    });
  }, [fileUrl]);

  useEffect(() => {
    if (!loadState.document || !isActiveDocument) {
      return;
    }

    const renderToken = activeRenderTokenRef.current;
    void renderPdfPage(loadState.document, currentPage, zoom, canvasRef, renderToken, activeRenderTokenRef, {
      onReady() {
        setLoadState((current) => (current.fileUrl === fileUrl ? { ...current, message: null } : current));
      },
      onError() {
        setLoadState((current) =>
          current.fileUrl === fileUrl ? { ...current, message: "PDF 页面渲染失败，请稍后重试。" } : current,
        );
      },
    });
  }, [currentPage, fileUrl, isActiveDocument, loadState.document, zoom]);

  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden p-0">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-line)] bg-[var(--color-panel)] p-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-muted)]">PDF 预览</p>
          <h2 className="mt-1 line-clamp-1 font-display text-[20px] leading-none tracking-[-0.03em]">
            {document?.filename ?? "暂无文档"}
          </h2>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex items-center gap-1 border-r border-[var(--color-line)] pr-2">
            <Button
              className="min-h-9 px-3 py-1 text-[13px]"
              disabled={!document || zoom <= MIN_ZOOM}
              aria-label="缩小 PDF"
              onClick={() => setZoom((current) => nextPdfZoom(current, "out"))}
            >
              -
            </Button>
            <span className="min-w-12 text-center text-[13px] text-[var(--color-muted)]">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              className="min-h-9 px-3 py-1 text-[13px]"
              disabled={!document || zoom >= MAX_ZOOM}
              aria-label="放大 PDF"
              onClick={() => setZoom((current) => nextPdfZoom(current, "in"))}
            >
              +
            </Button>
          </div>
          <Button
            className="min-h-9 px-3 py-1 text-[13px]"
            disabled={!document || currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          >
            上一页
          </Button>
          <span className="min-w-20 text-center text-[13px] text-[var(--color-muted)]">
            {totalPages ? `${currentPage} / ${totalPages}` : "-"}
          </span>
          <Button
            className="min-h-9 px-3 py-1 text-[13px]"
            disabled={!document || !totalPages || currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          >
            下一页
          </Button>
        </div>
      </div>
      <div className={getPdfPreviewSurfaceClassName()}>
        {message ? (
          <p className="mb-4 text-[15px] leading-[1.6] text-[var(--color-muted)]">
            {isPreviewLoading ? <LoadingIndicator label={message} /> : message}
          </p>
        ) : null}
        {previewPages.map((pageNumber) => (
          <div key={pageNumber} className={PDF_PREVIEW_PAGE_CLASS_NAME}>
            <p className="mb-2 text-center text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
              第 {pageNumber} 页
            </p>
            <canvas
              ref={canvasRef}
              data-pdf-page={pageNumber}
              className={getPdfCanvasClassName()}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}

export function createPdfFileUrl(documentId: string): string {
  return `/api/v1/documents/${documentId}/file`;
}

export function clampPdfPage(page: number, pageCount: number): number {
  if (!Number.isInteger(page) || page < 1) {
    return 1;
  }

  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return 1;
  }

  return Math.min(page, pageCount);
}

export function getSinglePreviewPage(page: number, pageCount: number): number[] {
  return [clampPdfPage(page, pageCount)];
}

export function getPdfPreviewSurfaceClassName(): string {
  return PDF_PREVIEW_SURFACE_CLASS_NAME;
}

export function getPdfCanvasClassName(): string {
  return PDF_CANVAS_CLASS_NAME;
}

export function shouldShowPdfPreviewLoading(
  document: DocumentSummary | undefined,
  fileUrl: string | null,
  isActiveDocument: boolean,
): boolean {
  return document?.status === "processing" || document?.status === "uploaded" || Boolean(fileUrl && !isActiveDocument);
}

export function pdfPreviewMessage(
  document: DocumentSummary | undefined,
  fileUrl: string | null,
  isActiveDocument: boolean,
  loadMessage: string | null = null,
): string | null {
  if (fileUrl) {
    return isActiveDocument ? loadMessage : "正在加载 PDF 预览...";
  }

  if (document?.status === "processing" || document?.status === "uploaded") {
    return "PDF 正在解析...";
  }

  if (document?.status === "failed") {
    return "PDF 解析失败，暂时无法预览。";
  }

  return "选择一个已解析文档后预览 PDF。";
}

async function loadPdfDocument(
  fileUrl: string,
  renderToken: number,
  activeRenderTokenRef: React.RefObject<number>,
  callbacks: {
    onReady(pdfDocument: PDFDocumentProxy): void;
    onError(): void;
  },
) {
  const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const loadingTask = pdfjs.getDocument({
    url: fileUrl,
    cMapUrl: PDFJS_ASSET_PATHS.cMapUrl,
    cMapPacked: true,
    standardFontDataUrl: PDFJS_ASSET_PATHS.standardFontDataUrl,
  });

  try {
    const pdf = await loadingTask.promise;
    if (activeRenderTokenRef.current !== renderToken) {
      await loadingTask.destroy();
      return;
    }

    callbacks.onReady(pdf);
  } catch {
    if (activeRenderTokenRef.current === renderToken) {
      callbacks.onError();
    }
  }
}

async function renderPdfPage(
  pdfDocument: PDFDocumentProxy,
  pageNumber: number,
  zoom: number,
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  renderToken: number,
  activeRenderTokenRef: React.RefObject<number>,
  callbacks: {
    onReady(): void;
    onError(): void;
  },
) {
  try {
    const canvas = await waitForCanvas(canvasRef, renderToken, activeRenderTokenRef);
    if (!canvas) {
      return;
    }

    const pdfPage = await pdfDocument.getPage(pageNumber);
    const viewport = pdfPage.getViewport({ scale: calculatePreviewScale(canvas.parentElement) * zoom });
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const metrics = calculateCanvasRenderMetrics(viewport, window.devicePixelRatio);
    canvas.width = metrics.canvasWidth;
    canvas.height = metrics.canvasHeight;
    canvas.style.width = `${metrics.cssWidth}px`;
    canvas.style.height = `${metrics.cssHeight}px`;

    const transform =
      metrics.outputScale === 1 ? undefined : [metrics.outputScale, 0, 0, metrics.outputScale, 0, 0];

    await pdfPage.render({ canvas, canvasContext: context, viewport, transform }).promise;

    if (activeRenderTokenRef.current === renderToken) {
      callbacks.onReady();
    }
  } catch {
    if (activeRenderTokenRef.current === renderToken) {
      callbacks.onError();
    }
  }
}

export function clampPdfZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) {
    return DEFAULT_ZOOM;
  }

  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100));
}

export function nextPdfZoom(zoom: number, direction: "in" | "out"): number {
  return clampPdfZoom(zoom + (direction === "in" ? ZOOM_STEP : -ZOOM_STEP));
}

function calculatePreviewScale(container: Element | null): number {
  if (!(container instanceof HTMLElement)) {
    return 1.05;
  }

  return Math.max(0.6, Math.min(1.2, Math.min((container.clientWidth - 24) / 720, (container.clientHeight - 30) / 960)));
}

export function calculateCanvasRenderMetrics(
  viewport: { width: number; height: number },
  devicePixelRatio: number,
): CanvasRenderMetrics {
  const outputScale = Math.max(1, devicePixelRatio || 1);
  const cssWidth = Math.floor(viewport.width);
  const cssHeight = Math.floor(viewport.height);

  return {
    canvasWidth: Math.floor(cssWidth * outputScale),
    canvasHeight: Math.floor(cssHeight * outputScale),
    cssWidth,
    cssHeight,
    outputScale,
  };
}

function waitForCanvas(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  renderToken: number,
  activeRenderTokenRef: React.RefObject<number>,
): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    function check() {
      if (activeRenderTokenRef.current !== renderToken) {
        resolve(null);
        return;
      }

      if (canvasRef.current) {
        resolve(canvasRef.current);
        return;
      }

      requestAnimationFrame(check);
    }

    requestAnimationFrame(check);
  });
}
