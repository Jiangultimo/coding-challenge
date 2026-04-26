export function extractDisplayPageNumber(text: string, physicalPageNumber: number): number {
  const candidates = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-6)
    .flatMap((line, index, lines) => createPageNumberCandidates(line, lines.length - index));

  const bestCandidate = candidates
    .filter((candidate) => candidate.value > 0 && candidate.value < 10000)
    .filter((candidate) => !looksLikeYear(candidate.value))
    .toSorted((a, b) => b.score - a.score)[0];

  return bestCandidate?.value ?? physicalPageNumber;
}

interface PageNumberCandidate {
  value: number;
  score: number;
}

function createPageNumberCandidates(line: string, distanceFromBottom: number): PageNumberCandidate[] {
  const normalized = line.normalize("NFKC");
  const compact = normalized.replace(/\s+/g, "");
  const hasReportFooterText = /腾讯控股有限公司|騰訊控股有限公司|年報|年报/.test(compact);
  const candidates: PageNumberCandidate[] = [];
  const edgeMatches = [
    ...normalized.matchAll(/^\s*(\d{1,4})(?=\D|$)/g),
    ...normalized.matchAll(/(?:^|[^\d,.%()-])(\d{1,4})\s*$/g),
  ];

  for (const match of edgeMatches) {
    if (!hasReportFooterText && !looksLikeStandaloneFooterLine(normalized, match[1])) {
      continue;
    }

    candidates.push({
      value: Number.parseInt(match[1], 10),
      score: scorePageNumberLine(normalized, distanceFromBottom, match.index ?? 0, hasReportFooterText),
    });
  }

  return candidates;
}

function looksLikeStandaloneFooterLine(line: string, value: string): boolean {
  return line.trim() === value;
}

function scorePageNumberLine(
  line: string,
  distanceFromBottom: number,
  matchIndex: number,
  hasReportFooterText: boolean,
): number {
  let score = 10 - distanceFromBottom;

  if (hasReportFooterText) {
    score += 8;
  }

  if (matchIndex === 0 || /\d{1,4}\s*$/.test(line)) {
    score += 4;
  }

  if (line.length <= 40) {
    score += 2;
  }

  return score;
}

function looksLikeYear(value: number): boolean {
  return value >= 1900 && value <= 2100;
}
