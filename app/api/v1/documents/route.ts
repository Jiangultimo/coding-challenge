import { createHash, randomUUID } from "node:crypto";
import { after } from "next/server";
import { NextRequest } from "next/server";
import { apiError, created, handleRouteError, ok } from "@/lib/api/responses";
import { createAppDatabase } from "@/lib/db/app-database";
import { createAppPdfStorage } from "@/lib/storage/app-storage";
import { ingestDocument } from "@/lib/pdf/ingestion";
import { extractPdfPages } from "@/lib/pdf/extractor";
import { embedTexts } from "@/lib/ai/openai-compatible";
import { describeError, logger } from "@/lib/logging/logger";
import { createConfiguredVectorStore } from "@/lib/vector/qdrant";
import type { DocumentDetail } from "@/lib/types";
import type { FieldError } from "@/lib/types";

interface FileLike {
  name: string;
  type: string;
  size?: number;
}

export function isPdfFile(file: FileLike): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

export function validateUploadFile(file: FileLike | null): { ok: true } | { ok: false; error: FieldError } {
  if (!file) {
    return {
      ok: false,
      error: { field: "file", message: "PDF file is required", code: "required" },
    };
  }

  if (!isPdfFile(file)) {
    return {
      ok: false,
      error: { field: "file", message: "Only PDF files are supported", code: "invalid_file_type" },
    };
  }

  return { ok: true };
}

export function createStoragePath(documentId: string, filename: string): string {
  const extension = filename.toLowerCase().endsWith(".pdf") ? ".pdf" : "";
  const basename = filename
    .replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return `${documentId}/${basename || "document"}${extension}`;
}

export function mapUploadStartedResponse(document: DocumentDetail | null) {
  if (!document) {
    throw new Error("Document not found after upload");
  }

  return created(document, `/api/v1/documents/${document.id}`);
}

export async function GET() {
  try {
    const db = createAppDatabase();
    return ok(await db.listDocuments());
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const entry = formData.get("file");
    const file = entry instanceof File ? entry : null;
    const validation = validateUploadFile(file);

    if (!validation.ok) {
      return apiError(422, "validation_error", "Request validation failed", [validation.error]);
    }

    if (!file) {
      return apiError(422, "validation_error", "Request validation failed", [
        { field: "file", message: "PDF file is required", code: "required" },
      ]);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const hash = createHash("sha256").update(bytes).digest("hex");
    const id = randomUUID();
    const storagePath = createStoragePath(id, file.name);
    logger.info("document.upload.received", {
      filename: file.name,
      byteLength: bytes.byteLength,
      storagePath,
    });
    const storage = createAppPdfStorage();
    const db = createAppDatabase();

    await storage.uploadPdf(storagePath, bytes);
    logger.info("document.upload.stored", {
      filename: file.name,
      byteLength: bytes.byteLength,
      storagePath,
    });
    const document = await db.createDocument({
      filename: file.name,
      storagePath,
      contentHash: hash,
    });
    logger.info("document.upload.created", {
      documentId: document.id,
      filename: document.filename,
      storagePath: document.storagePath,
    });
    await db.markDocumentProcessing(document.id);

    after(() => {
      void runDocumentIngestion(document.id).catch(() => {
        // ingestDocument persists the failed status and error message.
      });
    });

    const processingDocument = await db.getDocument(document.id);
    return mapUploadStartedResponse(processingDocument ?? { ...document, status: "processing" });
  } catch (error) {
    logger.error("document.upload.failed", {
      error: describeError(error),
    });
    return handleRouteError(error);
  }
}

async function runDocumentIngestion(documentId: string): Promise<void> {
  const storage = createAppPdfStorage();
  const db = createAppDatabase();
  const vectorStore = createConfiguredVectorStore();

  await ingestDocument(documentId, {
    repository: {
      getDocument: (id) => db.getDocument(id),
      markProcessing: (id) => db.markDocumentProcessing(id),
      replaceContent: (id, pages, chunks) => db.replaceDocumentContent(id, pages, chunks),
      markReady: (id, pageCount) => db.markDocumentReady(id, pageCount),
      markFailed: (id, errorMessage) => db.markDocumentFailed(id, errorMessage),
    },
    storage,
    extractor: extractPdfPages,
    embedder: embedTexts,
    vectorStore,
  });
}
