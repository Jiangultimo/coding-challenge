import type { DocumentChunk, DocumentPage } from "@/lib/types";

interface ChunkOptions {
  overlap?: number;
  semanticTargetSize?: number;
}

const DEFAULT_OVERLAP = 300;
const MIN_OVERLAP = 200;
const MAX_OVERLAP = 500;
const DEFAULT_SEMANTIC_TARGET_SIZE = 800;

export function chunkPages(pages: DocumentPage[], options: ChunkOptions = {}): DocumentChunk[] {
  const overlap = normalizeOverlap(options.overlap);
  const semanticTargetSize = options.semanticTargetSize ?? DEFAULT_SEMANTIC_TARGET_SIZE;
  const nonEmptyPages = pages
    .map((page) => ({ ...page, text: page.text.trim() }))
    .filter((page) => page.text.length > 0);

  return nonEmptyPages.flatMap((page, index) => {
    const previousText = nonEmptyPages[index - 1]?.text ?? "";
    const nextText = nonEmptyPages[index + 1]?.text ?? "";
    const before = previousText ? takeEnd(previousText, overlap) : "";
    const after = nextText ? takeStart(nextText, overlap) : "";
    const content = [before, page.text, after].filter(Boolean).join("\n\n").trim();

    return [
      createPageChunk(page, content, before.length, after.length),
      ...createRetrievalChunks(page, semanticTargetSize),
    ];
  });
}

function normalizeOverlap(overlap: number | undefined): number {
  const value = Number.isFinite(overlap) ? Number(overlap) : DEFAULT_OVERLAP;
  return Math.min(MAX_OVERLAP, Math.max(MIN_OVERLAP, value));
}

function takeStart(text: string, length: number): string {
  return text.slice(0, length).trim();
}

function takeEnd(text: string, length: number): string {
  return text.slice(Math.max(0, text.length - length)).trim();
}

function createPageChunk(
  page: DocumentPage,
  content: string,
  overlapBeforeChars: number,
  overlapAfterChars: number,
): DocumentChunk {
  return {
    documentId: "",
    pageStart: page.pageNumber,
    pageEnd: page.pageNumber,
    displayPageStart: page.displayPageNumber,
    displayPageEnd: page.displayPageNumber,
    content,
    quote: page.text.slice(0, 180),
    tokenCount: estimateTokens(content),
    metadata: {
      chunkingStrategy: "page",
      primaryPageNumber: page.pageNumber,
      primaryDisplayPageNumber: page.displayPageNumber,
      overlapBeforeChars,
      overlapAfterChars,
    },
  };
}

interface LineBlock {
  lines: string[];
  startLine: number;
  endLine: number;
}

function createRetrievalChunks(page: DocumentPage, semanticTargetSize: number): DocumentChunk[] {
  const blocks = buildLineBlocks(page.text);
  const chunks: DocumentChunk[] = [];
  let pendingText: LineBlock | null = null;

  for (const block of blocks) {
    const merged: LineBlock = pendingText ? mergeBlocks(pendingText, block) : block;
    if (merged.lines.join("\n").length <= semanticTargetSize) {
      pendingText = merged;
      continue;
    }

    if (pendingText) {
      chunks.push(createSemanticChunk(page, pendingText));
    }
    pendingText = block;
  }

  if (pendingText) {
    chunks.push(createSemanticChunk(page, pendingText));
  }

  return chunks;
}

function buildLineBlocks(text: string): LineBlock[] {
  const blocks: LineBlock[] = [];
  let current: LineBlock | null = null;
  const lines = text.split("\n");

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushLineBlock(blocks, current);
      current = null;
      return;
    }

    if (!current) {
      flushLineBlock(blocks, current);
      current = { lines: [trimmed], startLine: index, endLine: index };
      return;
    }

    current.lines.push(trimmed);
    current.endLine = index;
  });

  flushLineBlock(blocks, current);
  return blocks;
}

function flushLineBlock(blocks: LineBlock[], block: LineBlock | null): void {
  if (block?.lines.length) {
    blocks.push(block);
  }
}

function mergeBlocks(first: LineBlock, second: LineBlock): LineBlock {
  return {
    lines: [...first.lines, ...second.lines],
    startLine: first.startLine,
    endLine: second.endLine,
  };
}

function createSemanticChunk(page: DocumentPage, block: LineBlock): DocumentChunk {
  const content = block.lines.join("\n").trim();

  return createRetrievalChunk(page, content, "semantic", "text", block.startLine, block.endLine);
}

function createRetrievalChunk(
  page: DocumentPage,
  content: string,
  chunkingStrategy: "semantic",
  blockType: "text",
  startLine: number,
  endLine: number,
): DocumentChunk {
  return {
    documentId: "",
    pageStart: page.pageNumber,
    pageEnd: page.pageNumber,
    displayPageStart: page.displayPageNumber,
    displayPageEnd: page.displayPageNumber,
    content,
    quote: content.slice(0, 180),
    tokenCount: estimateTokens(content),
    metadata: {
      chunkingStrategy,
      blockType,
      primaryPageNumber: page.pageNumber,
      primaryDisplayPageNumber: page.displayPageNumber,
      startLine,
      endLine,
    },
  };
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 2);
}
