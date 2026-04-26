declare module "@/scripts/pdf-tools.mjs" {
  export interface PdfToolPage {
    pageNumber: number;
    displayPageNumber: number;
    text: string;
  }

  export interface PdfToolPageChunk {
    pageStart: number;
    pageEnd: number;
    displayPageStart: number;
    displayPageEnd: number;
    content: string;
    quote: string;
    tokenCount: number;
    metadata: {
      chunkingStrategy: "page";
      primaryPageNumber: number;
      primaryDisplayPageNumber: number;
      overlapBeforeChars: number;
      overlapAfterChars: number;
    };
  }

  export interface PdfToolSemanticChunk {
    pageStart: number;
    pageEnd: number;
    displayPageStart: number;
    displayPageEnd: number;
    content: string;
    quote: string;
    tokenCount: number;
    metadata: {
      chunkingStrategy: "semantic";
      blockType: "text";
      primaryPageNumber: number;
      primaryDisplayPageNumber: number;
      startLine: number;
      endLine: number;
    };
  }

  export type PdfToolChunk = PdfToolPageChunk | PdfToolSemanticChunk;

  export interface PdfToolChunkOptions {
    overlap?: number;
    semanticTargetSize?: number;
  }

  export function extractPdfMarkdown(inputPath: string, outputPath: string): Promise<{
    pageCount: number;
    outputPath: string;
  }>;

  export function chunkExtractedMarkdown(
    inputPath: string,
    outputPath: string,
    options?: PdfToolChunkOptions,
  ): Promise<{
    chunkCount: number;
    outputPath: string;
  }>;

  export function extractPdfPages(bytes: Uint8Array): Promise<PdfToolPage[]>;

  export function renderPagesMarkdown(title: string, pages: PdfToolPage[]): string;

  export function parsePagesMarkdown(markdown: string): PdfToolPage[];

  export function renderChunksMarkdown(title: string, chunks: PdfToolChunk[]): string;

  export function chunkPages(pages: PdfToolPage[], options?: PdfToolChunkOptions): PdfToolChunk[];
}
