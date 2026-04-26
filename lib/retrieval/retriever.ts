import type { EvidenceCandidate } from "@/lib/retrieval/types";

interface RetrievalDependencies {
  embedQuery(question: string): Promise<number[]>;
  vectorSearch(embedding: number[], documentIds: string[], limit: number): Promise<EvidenceCandidate[]>;
  keywordSearch(question: string, documentIds: string[], limit: number): Promise<EvidenceCandidate[]>;
}

const DEFAULT_SOURCE_LIMIT = 20;
const DEFAULT_KEYWORD_SUPPLEMENT_LIMIT = 6;
const DEFAULT_FUSED_LIMIT = 20;
const RRF_K = 60;

export function fuseCandidates(
  vectorCandidates: EvidenceCandidate[],
  keywordCandidates: EvidenceCandidate[],
  limit = DEFAULT_FUSED_LIMIT,
): EvidenceCandidate[] {
  const byId = new Map<string, EvidenceCandidate & { fusedScore: number }>();
  const addRankedCandidates = (candidates: EvidenceCandidate[]) => {
    candidates.forEach((candidate, index) => {
      const existing = byId.get(candidate.id);
      const fusedScore = 1 / (RRF_K + index + 1);

      byId.set(candidate.id, {
        ...(existing ?? candidate),
        score: Math.max(existing?.score ?? candidate.score, candidate.score),
        fusedScore: (existing?.fusedScore ?? 0) + fusedScore,
      });
    });
  };

  addRankedCandidates(vectorCandidates);
  addRankedCandidates(keywordCandidates);

  return [...byId.values()]
    .toSorted((a, b) => b.fusedScore - a.fusedScore)
    .slice(0, limit)
    .map(({ fusedScore, ...candidate }) => ({
      ...candidate,
      score: fusedScore,
    }));
}

export async function retrieveEvidence(
  question: string,
  documentIds: string[],
  dependencies: RetrievalDependencies,
): Promise<EvidenceCandidate[]> {
  const embedding = await dependencies.embedQuery(question);
  const [vectorCandidates, keywordCandidates] = await Promise.all([
    dependencies.vectorSearch(embedding, documentIds, DEFAULT_SOURCE_LIMIT),
    dependencies.keywordSearch(question, documentIds, DEFAULT_KEYWORD_SUPPLEMENT_LIMIT),
  ]);

  return fuseCandidates(vectorCandidates, keywordCandidates, DEFAULT_FUSED_LIMIT);
}
