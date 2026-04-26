import type { ReactNode } from "react";

type MarkdownBlock =
  | {
      type: "paragraph";
      text: string;
    }
  | {
      type: "table";
      headers: string[];
      rows: string[][];
    };

export function MarkdownContent({ content }: { content: string }) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-3">
      {blocks.map((block, index) => renderMarkdownBlock(block, index))}
    </div>
  );
}

export function parseMarkdownBlocks(content: string): MarkdownBlock[] {
  const lines = content.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let index = 0;

  while (index < lines.length) {
    if (isTableStart(lines, index)) {
      flushParagraph(blocks, paragraph);
      paragraph = [];

      const tableLines = [lines[index]];
      index += 2;

      while (index < lines.length && isTableRow(lines[index])) {
        tableLines.push(lines[index]);
        index += 1;
      }

      blocks.push(parseTable(tableLines));
      continue;
    }

    const line = lines[index]?.trim() ?? "";

    if (!line) {
      flushParagraph(blocks, paragraph);
      paragraph = [];
    } else {
      paragraph.push(line);
    }

    index += 1;
  }

  flushParagraph(blocks, paragraph);
  return blocks;
}

function renderMarkdownBlock(block: MarkdownBlock, index: number): ReactNode {
  if (block.type === "paragraph") {
    return (
      <p key={`paragraph-${index}`} className="whitespace-pre-wrap">
        {block.text}
      </p>
    );
  }

  return (
    <div key={`table-${index}`} className="overflow-x-auto">
      <table className="min-w-full border-collapse text-left text-[13px]">
        <thead>
          <tr>
            {block.headers.map((header, headerIndex) => (
              <th
                key={`${header}-${headerIndex}`}
                className="border border-[var(--color-line)] bg-[var(--color-panel-muted)] px-3 py-2 font-semibold"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={`row-${rowIndex}`}>
              {block.headers.map((_, cellIndex) => (
                <td key={`cell-${rowIndex}-${cellIndex}`} className="border border-[var(--color-line)] px-3 py-2 align-top">
                  {row[cellIndex] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function flushParagraph(blocks: MarkdownBlock[], lines: string[]): void {
  if (lines.length === 0) {
    return;
  }

  blocks.push({
    type: "paragraph",
    text: lines.join("\n"),
  });
}

function isTableStart(lines: string[], index: number): boolean {
  return isTableRow(lines[index] ?? "") && isTableSeparator(lines[index + 1] ?? "");
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.endsWith("|") && splitTableRow(trimmed).length >= 2;
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length >= 2 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function parseTable(lines: string[]): Extract<MarkdownBlock, { type: "table" }> {
  const headers = splitTableRow(lines[0]);
  const rows = lines.slice(1).map(splitTableRow);

  return {
    type: "table",
    headers,
    rows,
  };
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}
