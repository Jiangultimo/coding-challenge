import { describe, expect, it, vi } from "vitest";
import { ingestDocument } from "@/lib/pdf/ingestion";
import type { AppLogger } from "@/lib/logging/logger";
import type { DocumentChunk } from "@/lib/types";

function createMockLogger(): AppLogger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    now: vi.fn().mockReturnValue(0),
  };
}

describe("ingestDocument", () => {
  it("marks processing, extracts pages, embeds chunks, replaces existing vectors, persists content, upserts vectors, and marks ready", async () => {
    const logger = createMockLogger();
    const calls: string[] = [];
    const repository = {
      getDocument: vi.fn().mockResolvedValue({
        id: "doc_1",
        filename: "report.pdf",
        storagePath: "documents/doc_1.pdf",
        status: "uploaded",
      }),
      markProcessing: vi.fn(async () => {
        calls.push("processing");
      }),
      replaceContent: vi.fn(async (_documentId, _pages, chunks: DocumentChunk[]) => {
        calls.push("replace");
        return chunks.map((chunk, index) => ({
          id: `chunk_${index + 1}`,
          documentId: chunk.documentId,
          pageStart: chunk.pageStart,
          pageEnd: chunk.pageEnd,
          displayPageStart: chunk.displayPageStart,
          displayPageEnd: chunk.displayPageEnd,
          content: chunk.content,
          quote: chunk.quote,
          tokenCount: chunk.tokenCount,
        }));
      }),
      markReady: vi.fn(async () => {
        calls.push("ready");
      }),
      markFailed: vi.fn(async () => {
        calls.push("failed");
      }),
    };
    const storage = {
      downloadPdf: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
    };
    const extractor = vi.fn().mockResolvedValue([
      { pageNumber: 1, displayPageNumber: 1, text: "收入为人民币6,604亿元" },
      { pageNumber: 2, displayPageNumber: 2, text: "AI 战略" },
    ]);
    const embedder = vi.fn().mockResolvedValue([
      [0.1, 0.2],
      [0.3, 0.4],
      [0.5, 0.6],
      [0.7, 0.8],
    ]);
    const vectorStore = {
      deleteDocumentVectors: vi.fn(async () => {
        calls.push("delete-vectors");
      }),
      upsertChunks: vi.fn(async () => {
        calls.push("upsert-vectors");
      }),
    };

    await ingestDocument("doc_1", { repository, storage, extractor, embedder, vectorStore, logger });

    expect(extractor).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]), { filename: "report.pdf", logger });
    expect(calls).toEqual(["processing", "delete-vectors", "replace", "upsert-vectors", "ready"]);
    expect(repository.replaceContent).toHaveBeenCalledWith(
      "doc_1",
      expect.arrayContaining([{ pageNumber: 1, displayPageNumber: 1, text: "收入为人民币6,604亿元" }]),
      expect.arrayContaining([
        expect.objectContaining({
          documentId: "doc_1",
          displayPageStart: 1,
          embedding: [0.1, 0.2],
          metadata: expect.objectContaining({ chunkingStrategy: "page" }),
        }),
        expect.objectContaining({
          documentId: "doc_1",
          displayPageStart: 1,
          embedding: [0.3, 0.4],
          metadata: expect.objectContaining({ chunkingStrategy: "semantic" }),
        }),
        expect.objectContaining({
          documentId: "doc_1",
          displayPageStart: 2,
          embedding: [0.5, 0.6],
          metadata: expect.objectContaining({ chunkingStrategy: "page" }),
        }),
        expect.objectContaining({
          documentId: "doc_1",
          displayPageStart: 2,
          embedding: [0.7, 0.8],
          metadata: expect.objectContaining({ chunkingStrategy: "semantic" }),
        }),
      ]),
    );
    expect(vectorStore.deleteDocumentVectors).toHaveBeenCalledWith(["doc_1"]);
    expect(vectorStore.upsertChunks).toHaveBeenCalledWith([
      expect.objectContaining({ id: "chunk_1", documentId: "doc_1", filename: "report.pdf", embedding: [0.1, 0.2] }),
      expect.objectContaining({ id: "chunk_2", documentId: "doc_1", filename: "report.pdf", embedding: [0.3, 0.4] }),
      expect.objectContaining({ id: "chunk_3", documentId: "doc_1", filename: "report.pdf", embedding: [0.5, 0.6] }),
      expect.objectContaining({ id: "chunk_4", documentId: "doc_1", filename: "report.pdf", embedding: [0.7, 0.8] }),
    ]);
    expect(repository.markReady).toHaveBeenCalledWith("doc_1", 2);
    expect(logger.info).toHaveBeenCalledWith(
      "document.ingestion.started",
      expect.objectContaining({ documentId: "doc_1", filename: "report.pdf" }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "document.ingestion.extracted",
      expect.objectContaining({ documentId: "doc_1", pageCount: 2 }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "document.ingestion.embedded",
      expect.objectContaining({ documentId: "doc_1", chunkCount: 4, embeddingCount: 4 }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "document.ingestion.ready",
      expect.objectContaining({ documentId: "doc_1", pageCount: 2, vectorCount: 4 }),
    );
  });

  it("marks failed when extraction throws", async () => {
    const logger = createMockLogger();
    const repository = {
      getDocument: vi.fn().mockResolvedValue({
        id: "doc_1",
        filename: "report.pdf",
        storagePath: "documents/doc_1.pdf",
        status: "uploaded",
      }),
      markProcessing: vi.fn(),
      replaceContent: vi.fn().mockResolvedValue([]),
      markReady: vi.fn(),
      markFailed: vi.fn(),
    };

    await expect(
      ingestDocument("doc_1", {
        repository,
        storage: { downloadPdf: vi.fn().mockResolvedValue(new Uint8Array([1])) },
        extractor: vi.fn().mockRejectedValue(new Error("bad pdf")),
        embedder: vi.fn(),
        vectorStore: { deleteDocumentVectors: vi.fn(), upsertChunks: vi.fn() },
        logger,
      }),
    ).rejects.toThrow("bad pdf");

    expect(repository.markFailed).toHaveBeenCalledWith("doc_1", "bad pdf");
    expect(logger.error).toHaveBeenCalledWith(
      "document.ingestion.failed",
      expect.objectContaining({ documentId: "doc_1", error: "bad pdf" }),
    );
  });
});
