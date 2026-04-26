#!/usr/bin/env node
import { chunkExtractedMarkdown } from "./pdf-tools.mjs";

const [inputPath, outputPath, overlapArg] = process.argv.slice(2);

if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/chunk-markdown.mjs <extracted.md> <chunks.md> [overlap]");
  process.exit(1);
}

const result = await chunkExtractedMarkdown(inputPath, outputPath, {
  overlap: overlapArg ? Number(overlapArg) : undefined,
});

console.log(`Wrote ${result.chunkCount} chunks to ${result.outputPath}`);
