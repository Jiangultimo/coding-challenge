import type { EvidenceCandidate, RerankScore } from "@/lib/retrieval/types";

const MIN_ABSOLUTE_RERANK_SCORE = 0.1;
const STRONG_RERANK_SCORE = 0.4;
const RELATIVE_SCORE_RATIO = 0.7;
const FACTUAL_MAX_RERANKED_EVIDENCE = 6;
const SYNTHESIS_MAX_RERANKED_EVIDENCE = 10;

export async function rerankEvidence(
  question: string,
  candidates: EvidenceCandidate[],
  scorer: (question: string, candidates: EvidenceCandidate[]) => Promise<RerankScore[]>,
): Promise<EvidenceCandidate[]> {
  if (candidates.length === 0) {
    return [];
  }

  const scores = await scorer(question, candidates);
  const scoreById = new Map(scores.map((score) => [score.id, score]));
  const ranked = candidates
    .map((candidate) => {
      const score = scoreById.get(candidate.id);
      return {
        ...candidate,
        score: score?.relevance ?? candidate.score,
        canAnswer: score?.canAnswer ?? false,
      };
    })
    .filter((candidate) => candidate.canAnswer)
    .toSorted((a, b) => b.score - a.score);
  const bestScore = ranked[0]?.score ?? 0;
  const relativeFloor = bestScore * RELATIVE_SCORE_RATIO;
  const maxEvidence = isBroadSynthesisQuestion(question)
    ? SYNTHESIS_MAX_RERANKED_EVIDENCE
    : FACTUAL_MAX_RERANKED_EVIDENCE;

  return ranked
    .filter(
      (candidate) =>
        candidate.score >= MIN_ABSOLUTE_RERANK_SCORE &&
        (candidate.score >= STRONG_RERANK_SCORE || candidate.score >= relativeFloor),
    )
    .slice(0, maxEvidence)
    .map((candidate) => ({
      id: candidate.id,
      documentId: candidate.documentId,
      filename: candidate.filename,
      pageStart: candidate.pageStart,
      pageEnd: candidate.pageEnd,
      displayPageStart: candidate.displayPageStart,
      displayPageEnd: candidate.displayPageEnd,
      content: candidate.content,
      quote: candidate.quote,
      score: candidate.score,
    }));
}

function isBroadSynthesisQuestion(question: string): boolean {
  return /总结|概括|归纳|分析|对比|比较|表格|列表|整理|各业务|多个|分别|整体|综合|overview|summary|compare|table/i.test(
    question,
  );
}
