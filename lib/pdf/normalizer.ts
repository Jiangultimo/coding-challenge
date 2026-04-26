const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function normalizePageText(input: string): string {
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

function containsMarkdownTable(input: string): boolean {
  return /^\s*\|.+\|\s*$/m.test(input) && /^\s*\|[\s:-]+\|/m.test(input);
}

function containsDelimitedTable(input: string): boolean {
  return input.split("\n").filter((line) => line.split("\t").length >= 3).length >= 2;
}
