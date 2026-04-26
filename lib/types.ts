export type DocumentStatus = "uploaded" | "processing" | "ready" | "failed";

export interface DocumentSummary {
  id: string;
  filename: string;
  status: DocumentStatus;
  pageCount: number | null;
  createdAt: string;
  updatedAt: string;
  errorMessage?: string | null;
}

export interface DocumentDetail extends DocumentSummary {
  storagePath: string;
  contentHash: string;
}

export interface DocumentPage {
  pageNumber: number;
  displayPageNumber: number;
  text: string;
}

export interface DocumentChunk {
  id?: string;
  documentId: string;
  pageStart: number;
  pageEnd: number;
  displayPageStart: number;
  displayPageEnd: number;
  content: string;
  quote: string;
  tokenCount: number;
  embedding?: number[];
  metadata?: Record<string, unknown>;
}

export interface Citation {
  documentId: string;
  filename: string;
  page: number;
  physicalPage: number;
  quote: string;
}

export interface ChatAnswer {
  answer: string;
  citations: Citation[];
  supported: boolean;
}

export interface FieldError {
  field: string;
  message: string;
  code: string;
}
