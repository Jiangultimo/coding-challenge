import { NextRequest } from "next/server";
import { apiError, handleRouteError, ok } from "@/lib/api/responses";
import { createAppDatabase } from "@/lib/db/app-database";
import { createAppPdfStorage } from "@/lib/storage/app-storage";
import { ingestDocument } from "@/lib/pdf/ingestion";
import { extractPdfPages } from "@/lib/pdf/extractor";
import { embedTexts } from "@/lib/ai/openai-compatible";
import { describeError, logger } from "@/lib/logging/logger";
import { createConfiguredVectorStore } from "@/lib/vector/qdrant";

export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const db = createAppDatabase();
    const document = await db.getDocument(id);

    if (!document) {
      return apiError(404, "not_found", "Document not found");
    }

    logger.info("document.retry.started", {
      documentId: id,
      filename: document.filename,
      status: document.status,
    });
    const storage = createAppPdfStorage();
    const vectorStore = createConfiguredVectorStore();

    await ingestDocument(id, {
      repository: {
        getDocument: (documentId) => db.getDocument(documentId),
        markProcessing: (documentId) => db.markDocumentProcessing(documentId),
        replaceContent: (documentId, pages, chunks) => db.replaceDocumentContent(documentId, pages, chunks),
        markReady: (documentId, pageCount) => db.markDocumentReady(documentId, pageCount),
        markFailed: (documentId, errorMessage) => db.markDocumentFailed(documentId, errorMessage),
      },
      storage,
      extractor: extractPdfPages,
      embedder: embedTexts,
      vectorStore,
    });

    const updatedDocument = await db.getDocument(id);
    logger.info("document.retry.completed", {
      documentId: id,
      status: updatedDocument?.status,
      pageCount: updatedDocument?.pageCount,
    });
    return ok(updatedDocument);
  } catch (error) {
    logger.error("document.retry.failed", {
      error: describeError(error),
    });
    return handleRouteError(error);
  }
}
