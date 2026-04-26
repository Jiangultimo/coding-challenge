import fs from "node:fs/promises";
import path from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ROW_Y_TOLERANCE = 3;
const COLUMN_GAP_THRESHOLD = 24;
const DEFAULT_OVERLAP = 300;
const MIN_OVERLAP = 200;
const MAX_OVERLAP = 500;
const DEFAULT_SEMANTIC_TARGET_SIZE = 800;
const PAGE_HEADING_PATTERN = /^## Page (\d+)(?: \(display page (\d+)\))?$/;

export async function extractPdfMarkdown(inputPath, outputPath) {
  const bytes = new Uint8Array(await fs.readFile(inputPath));
  const pages = await extractPdfPages(bytes);
  const markdown = renderPagesMarkdown(path.basename(inputPath), pages);

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, markdown, "utf8");

  return { pageCount: pages.length, outputPath };
}

export async function chunkExtractedMarkdown(inputPath, outputPath, options = {}) {
  const markdown = await fs.readFile(inputPath, "utf8");
  const pages = parsePagesMarkdown(markdown);
  const chunks = chunkPages(pages, options);
  const output = renderChunksMarkdown(path.basename(inputPath), chunks);

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, output, "utf8");

  return { chunkCount: chunks.length, outputPath };
}

export async function extractPdfPages(bytes) {
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    cMapUrl: "node_modules/pdfjs-dist/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "node_modules/pdfjs-dist/standard_fonts/",
  });
  const document = await loadingTask.promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const items = textContent.items
      .filter((item) => item.str.trim().length > 0)
      .map((item) => ({
        str: item.str,
        transform: item.transform,
        x: item.transform[4] ?? 0,
        y: item.transform[5] ?? 0,
      }));
    const rawText = formatRows(items);

    pages.push({
      pageNumber,
      displayPageNumber: extractDisplayPageNumber(rawText, pageNumber),
      text: normalizePageText(rawText),
    });
  }

  return pages;
}

export function renderPagesMarkdown(title, pages) {
  const body = pages
    .map(
      (page) => `## Page ${page.pageNumber} (display page ${page.displayPageNumber})

${page.text || "_No text extracted._"}`,
    )
    .join("\n\n---\n\n");

  return `# Extracted PDF Text: ${title}

${body}
`;
}

export function parsePagesMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const pages = [];
  let current = null;

  for (const line of lines) {
    const match = line.match(PAGE_HEADING_PATTERN);

    if (match) {
      if (current) {
        pages.push(finalizeParsedPage(current));
      }

      current = {
        pageNumber: Number(match[1]),
        displayPageNumber: Number(match[2] ?? match[1]),
        lines: [],
      };
      continue;
    }

    if (current && line.trim() !== "---") {
      current.lines.push(line);
    }
  }

  if (current) {
    pages.push(finalizeParsedPage(current));
  }

  return pages;
}

export function renderChunksMarkdown(title, chunks) {
  const body = chunks
    .map(
      (chunk, index) => `<!-- CHUNK ${index + 1} | strategy ${chunk.metadata.chunkingStrategy} | primary page ${chunk.metadata.primaryPageNumber} | display page ${chunk.metadata.primaryDisplayPageNumber} | chars ${chunk.content.length} | overlap before ${chunk.metadata.overlapBeforeChars ?? 0} | overlap after ${chunk.metadata.overlapAfterChars ?? 0} -->

${chunk.content}`,
    )
    .join("\n\n---CHUNK---\n\n");

  return `# PDF Chunks: ${title}

${body}
`;
}

export function chunkPages(pages, options = {}) {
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

function finalizeParsedPage(page) {
  return {
    pageNumber: page.pageNumber,
    displayPageNumber: page.displayPageNumber,
    text: page.lines.join("\n").replace(/^---\n?/, "").trim(),
  };
}

function normalizePageText(input) {
  const normalized = input
    .normalize("NFKC")
    .replace(CONTROL_CHARS, "")
    .replace(/\r\n?/g, "\n");

  if (containsMarkdownTable(normalized) || containsDelimitedTable(normalized)) {
    return normalized
      .split("\n")
      .map((line) => line.replace(/ +/g, " ").replace(/\t+/g, "\t").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  return normalized
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function containsMarkdownTable(input) {
  return /^\s*\|.+\|\s*$/m.test(input) && /^\s*\|[\s:-]+\|/m.test(input);
}

function containsDelimitedTable(input) {
  return input.split("\n").filter((line) => line.split("\t").length >= 3).length >= 2;
}

function formatRows(items) {
  return groupRows(items)
    .map((row) => formatRow(row.items))
    .filter((line) => line.length > 0)
    .join("\n");
}

function groupRows(items) {
  const rows = [];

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

function formatRow(items) {
  return items.reduce((parts, item, index) => {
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

function extractDisplayPageNumber(rawText, fallbackPageNumber) {
  const lines = rawText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const candidates = [...lines.slice(0, 3), ...lines.slice(-5)];

  for (const line of candidates) {
    const match = line.match(/(?:^|\s)(\d{1,4})(?:\s*)$/);

    if (match) {
      return Number(match[1]);
    }
  }

  return fallbackPageNumber;
}

function normalizeOverlap(overlap) {
  const value = Number.isFinite(overlap) ? Number(overlap) : DEFAULT_OVERLAP;
  return Math.min(MAX_OVERLAP, Math.max(MIN_OVERLAP, value));
}

function takeStart(text, length) {
  return text.slice(0, length).trim();
}

function takeEnd(text, length) {
  return text.slice(Math.max(0, text.length - length)).trim();
}

function createPageChunk(page, content, overlapBeforeChars, overlapAfterChars) {
  return {
    pageStart: page.pageNumber,
    pageEnd: page.pageNumber,
    displayPageStart: page.displayPageNumber,
    displayPageEnd: page.displayPageNumber,
    content,
    quote: page.text.slice(0, 180),
    tokenCount: Math.ceil(content.length / 2),
    metadata: {
      chunkingStrategy: "page",
      primaryPageNumber: page.pageNumber,
      primaryDisplayPageNumber: page.displayPageNumber,
      overlapBeforeChars,
      overlapAfterChars,
    },
  };
}

function createRetrievalChunks(page, semanticTargetSize) {
  const blocks = buildLineBlocks(page.text);
  const chunks = [];
  let pendingText = null;

  for (const block of blocks) {
    const merged = pendingText ? mergeBlocks(pendingText, block) : block;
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

function buildLineBlocks(text) {
  const blocks = [];
  let current = null;

  text.split("\n").forEach((line, index) => {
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

function flushLineBlock(blocks, block) {
  if (block?.lines.length) {
    blocks.push(block);
  }
}

function mergeBlocks(first, second) {
  return {
    lines: [...first.lines, ...second.lines],
    startLine: first.startLine,
    endLine: second.endLine,
  };
}

function createSemanticChunk(page, block) {
  const content = block.lines.join("\n").trim();

  return createRetrievalChunk(page, content, "semantic", "text", block.startLine, block.endLine);
}

function createRetrievalChunk(page, content, chunkingStrategy, blockType, startLine, endLine) {
  return {
    pageStart: page.pageNumber,
    pageEnd: page.pageNumber,
    displayPageStart: page.displayPageNumber,
    displayPageEnd: page.displayPageNumber,
    content,
    quote: content.slice(0, 180),
    tokenCount: Math.ceil(content.length / 2),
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
