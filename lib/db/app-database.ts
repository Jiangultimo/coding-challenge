import {
  createDocument,
  getChunksByIds,
  getDocument,
  listDocuments,
  listReadyDocumentIds,
  markDocumentFailed,
  markDocumentProcessing,
  markDocumentReady,
  replaceDocumentContent,
} from "@/lib/db/documents-repository";
import { createPostgresClient } from "@/lib/db/postgres";
import { keywordSearchChunks } from "@/lib/db/retrieval-repository";
import type { DocumentChunk, DocumentDetail, DocumentPage, DocumentSummary } from "@/lib/types";
import type { EvidenceCandidate } from "@/lib/retrieval/types";

interface CreateDocumentInput {
  filename: string;
  storagePath: string;
  contentHash: string;
}

export interface AppDatabase {
  createDocument(input: CreateDocumentInput): Promise<DocumentDetail>;
  getDocument(id: string): Promise<DocumentDetail | null>;
  listDocuments(): Promise<DocumentSummary[]>;
  listReadyDocumentIds(): Promise<string[]>;
  markDocumentProcessing(id: string): Promise<void>;
  markDocumentReady(id: string, pageCount: number): Promise<void>;
  markDocumentFailed(id: string, errorMessage: string): Promise<void>;
  replaceDocumentContent(
    documentId: string,
    pages: DocumentPage[],
    chunks: DocumentChunk[],
  ): Promise<DocumentChunk[]>;
  getChunksByIds(ids: string[]): Promise<EvidenceCandidate[]>;
  keywordSearchChunks(question: string, documentIds: string[], limit: number): Promise<EvidenceCandidate[]>;
}

export function createAppDatabase(): AppDatabase {
  const db = createPostgresClient();

  return {
    createDocument: (input) => createDocument(db, input),
    getDocument: (id) => getDocument(db, id),
    listDocuments: () => listDocuments(db),
    listReadyDocumentIds: () => listReadyDocumentIds(db),
    markDocumentProcessing: (id) => markDocumentProcessing(db, id),
    markDocumentReady: (id, pageCount) => markDocumentReady(db, id, pageCount),
    markDocumentFailed: (id, errorMessage) => markDocumentFailed(db, id, errorMessage),
    replaceDocumentContent: (documentId, pages, chunks) =>
      replaceDocumentContent(db, documentId, pages, chunks),
    getChunksByIds: (ids) => getChunksByIds(db, ids),
    keywordSearchChunks: (question, documentIds, limit) =>
      keywordSearchChunks(db, question, documentIds, limit),
  };
}
