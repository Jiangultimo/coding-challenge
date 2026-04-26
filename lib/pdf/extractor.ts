import { normalizePageText } from "@/lib/pdf/normalizer";
import { extractDisplayPageNumber } from "@/lib/pdf/page-number";
import type { DocumentPage } from "@/lib/types";
import type { AppLogger } from "@/lib/logging/logger";

interface PdfTextItem {
  str: string;
  transform: number[];
}

interface PositionedTextItem extends PdfTextItem {
  x: number;
  y: number;
}

interface TextRow {
  y: number;
  items: PositionedTextItem[];
}

interface ExtractPdfPagesOptions {
  filename?: string;
  logger?: AppLogger;
}

const ROW_Y_TOLERANCE = 3;
const COLUMN_GAP_THRESHOLD = 24;
const LOG_TEXT_PREVIEW_LENGTH = 120;

export async function extractPdfPages(bytes: Uint8Array, filename?: string): Promise<DocumentPage[]>;
export async function extractPdfPages(bytes: Uint8Array, options?: ExtractPdfPagesOptions): Promise<DocumentPage[]>;
export async function extractPdfPages(
  bytes: Uint8Array,
  optionsOrFilename: ExtractPdfPagesOptions | string = {},
): Promise<DocumentPage[]> {
  const options = typeof optionsOrFilename === "string" ? { filename: optionsOrFilename } : optionsOrFilename;

  options.logger?.info("pdf.extract.started", {
    filename: options.filename,
    byteLength: bytes.byteLength,
  });
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    cMapUrl: "node_modules/pdfjs-dist/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "node_modules/pdfjs-dist/standard_fonts/",
  });
  const document = await loadingTask.promise;
  const pages: DocumentPage[] = [];

  options.logger?.info("pdf.extract.document_loaded", {
    filename: options.filename,
    pageCount: document.numPages,
  });

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const items: PositionedTextItem[] = (textContent.items as PdfTextItem[])
      .filter((item) => item.str.trim().length > 0)
      .map((item) => ({
        ...item,
        x: item.transform[4] ?? 0,
        y: item.transform[5] ?? 0,
      }));

    const rawText = formatRows(items);
    const normalizedText = normalizePageText(rawText);
    const displayPageNumber = extractDisplayPageNumber(rawText, pageNumber);

    pages.push({
      pageNumber,
      displayPageNumber,
      text: normalizedText,
    });

    options.logger?.info("pdf.extract.page_completed", {
      filename: options.filename,
      pageNumber,
      displayPageNumber,
      textItemCount: items.length,
      rawTextLength: rawText.length,
      normalizedTextLength: normalizedText.length,
      textPreview: normalizedText.slice(0, LOG_TEXT_PREVIEW_LENGTH),
    });
  }

  options.logger?.info("pdf.extract.completed", {
    filename: options.filename,
    pageCount: pages.length,
    totalTextLength: pages.reduce((sum, page) => sum + page.text.length, 0),
  });

  return pages;
}

function formatRows(items: PositionedTextItem[]): string {
  return groupRows(items)
    .map((row) => formatRow(row.items))
    .filter((line) => line.length > 0)
    .join("\n");
}

function groupRows(items: PositionedTextItem[]): TextRow[] {
  const rows: TextRow[] = [];

  for (const item of items.toSorted((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= ROW_Y_TOLERANCE);

    if (row) {
      row.items.push(item);
      row.y = (row.y * (row.items.length - 1) + item.y) / row.items.length;
      continue;
    }

    rows.push({ y: item.y, items: [item] });
  }

  return rows.map((row) => ({
    ...row,
    items: row.items.toSorted((a, b) => a.x - b.x),
  }));
}

function formatRow(items: PositionedTextItem[]): string {
  return items.reduce<string[]>((parts, item, index) => {
    const text = item.str.trim();

    if (!text) {
      return parts;
    }

    if (index === 0) {
      parts.push(text);
      return parts;
    }

    const previous = items[index - 1];
    const gap = item.x - previous.x;
    const separator = gap >= COLUMN_GAP_THRESHOLD ? "\t" : " ";
    parts.push(`${separator}${text}`);
    return parts;
  }, []).join("");
}
