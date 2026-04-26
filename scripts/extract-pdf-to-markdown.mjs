#!/usr/bin/env node
import { extractPdfMarkdown } from "./pdf-tools.mjs";

const [inputPath, outputPath] = process.argv.slice(2);

if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/extract-pdf-to-markdown.mjs <input.pdf> <output.md>");
  process.exit(1);
}

const result = await extractPdfMarkdown(inputPath, outputPath);
console.log(`Extracted ${result.pageCount} pages to ${result.outputPath}`);
