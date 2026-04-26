import { chunkPages } from "@/lib/pdf/chunker";
import { describeError, logger as defaultLogger } from "@/lib/logging/logger";
import { normalizePageText } from "@/lib/pdf/normalizer";
import type { DocumentChunk, DocumentDetail, DocumentPage } from "@/lib/types";
import type { AppLogger } from "@/lib/logging/logger";

interface IngestionRepository {
  getDocument(id: string): Promise<Pick<DocumentDetail, "id" | "filename" | "storagePath" | "status"> | null>;
  markProcessing(id: string): Promise<void>;
  replaceContent(documentId: string, pages: DocumentPage[], chunks: DocumentChunk[]): Promise<DocumentChunk[]>;
  markReady(id: string, pageCount: number): Promise<void>;
  markFailed(id: string, errorMessage: string): Promise<void>;
}

interface IngestionStorage {
  downloadPdf(path: string): Promise<Uint8Array>;
}

interface IngestionDependencies {
  repository: IngestionRepository;
  storage: IngestionStorage;
  extractor(bytes: Uint8Array, options?: { filename?: string; logger?: AppLogger }): Promise<DocumentPage[]>;
  embedder(texts: string[]): Promise<number[][]>;
  vectorStore: {
    deleteDocumentVectors(documentIds: string[]): Promise<void>;
    upsertChunks(chunks: Array<DocumentChunk & { id: string }>): Promise<void>;
  };
  logger?: AppLogger;
}

export async function ingestDocument(documentId: string, dependencies: IngestionDependencies): Promise<void> {
  const logger = dependencies.logger ?? defaultLogger;
  const document = await dependencies.repository.getDocument(documentId);

  if (!document) {
    throw new Error("Document not found");
  }

  logger.info("document.ingestion.started", {
    documentId,
    filename: document.filename,
    status: document.status,
  });
  await dependencies.repository.markProcessing(documentId);

  try {
    const bytes = await dependencies.storage.downloadPdf(document.storagePath);
    logger.info("document.ingestion.pdf_downloaded", {
      documentId,
      byteLength: bytes.byteLength,
    });
    const pages = (await dependencies.extractor(bytes, { filename: document.filename, logger })).map((page) => ({
      pageNumber: page.pageNumber,
      displayPageNumber: page.displayPageNumber,
      text: normalizePageText(page.text),
    }));
    logger.info("document.ingestion.extracted", {
      documentId,
      pageCount: pages.length,
    });
    const chunksWithoutDocumentId = chunkPages(pages);
    logger.info("document.ingestion.chunked", {
      documentId,
      chunkCount: chunksWithoutDocumentId.length,
    });
    const embeddings = await dependencies.embedder(chunksWithoutDocumentId.map((chunk) => chunk.content));
    logger.info("document.ingestion.embedded", {
      documentId,
      chunkCount: chunksWithoutDocumentId.length,
      embeddingCount: embeddings.length,
    });
    const chunks = chunksWithoutDocumentId.map((chunk, index) => ({
      ...chunk,
      documentId,
      embedding: embeddings[index],
    }));

    await dependencies.vectorStore.deleteDocumentVectors([documentId]);
    logger.info("document.ingestion.vectors_deleted", {
      documentId,
    });
    const persistedChunks = await dependencies.repository.replaceContent(documentId, pages, chunks);
    logger.info("document.ingestion.persisted", {
      documentId,
      pageCount: pages.length,
      chunkCount: persistedChunks.length,
    });
    const chunksForVectorStore = persistedChunks
      .map((chunk, index) => ({
        ...chunk,
        filename: document.filename,
        embedding: chunk.embedding ?? chunks[index]?.embedding,
      }))
      .filter(hasChunkIdAndEmbedding);

    await dependencies.vectorStore.upsertChunks(chunksForVectorStore);
    logger.info("document.ingestion.vectors_upserted", {
      documentId,
      vectorCount: chunksForVectorStore.length,
    });
    await dependencies.repository.markReady(documentId, pages.length);
    logger.info("document.ingestion.ready", {
      documentId,
      pageCount: pages.length,
      chunkCount: persistedChunks.length,
      vectorCount: chunksForVectorStore.length,
    });
  } catch (error) {
    const message = describeError(error);
    logger.error("document.ingestion.failed", {
      documentId,
      filename: document.filename,
      error: message,
    });
    await dependencies.repository.markFailed(documentId, message);
    throw error;
  }
}

function hasChunkIdAndEmbedding<T extends DocumentChunk>(
  chunk: T,
): chunk is T & { id: string; embedding: number[] } {
  return Boolean(chunk.id && chunk.embedding);
}
