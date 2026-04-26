export interface EvidenceCandidate {
  id: string;
  documentId: string;
  filename?: string;
  pageStart: number;
  pageEnd: number;
  displayPageStart: number;
  displayPageEnd: number;
  content: string;
  quote: string;
  score: number;
}

export interface RerankScore {
  id: string;
  relevance: number;
  canAnswer: boolean;
}
