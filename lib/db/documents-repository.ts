import type {
  DocumentChunk,
  DocumentDetail,
  DocumentPage,
  DocumentStatus,
  DocumentSummary,
} from "@/lib/types";
import type { Queryable } from "@/lib/db/postgres";

type JsonObject = { readonly [key: string]: JsonObject | string | number | boolean | null | readonly JsonObject[] };

interface DocumentRow {
  id: string;
  filename: string;
  storage_path: string;
  status: DocumentStatus;
  page_count: number | null;
  content_hash: string;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

interface ChunkRow {
  id: string;
  document_id: string;
  filename?: string;
  page_start: number;
  page_end: number;
  display_page_start?: number | null;
  display_page_end?: number | null;
  content: string;
  quote: string;
}

interface CreateDocumentInput {
  filename: string;
  storagePath: string;
  contentHash: string;
}

function mapSummary(row: DocumentRow): DocumentSummary {
  return {
    id: row.id,
    filename: row.filename,
    status: row.status,
    pageCount: row.page_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    errorMessage: row.error_message,
  };
}

function mapDetail(row: DocumentRow): DocumentDetail {
  return {
    ...mapSummary(row),
    storagePath: row.storage_path,
    contentHash: row.content_hash,
  };
}

export async function createDocument(db: Queryable, input: CreateDocumentInput): Promise<DocumentDetail> {
  const rows = await db.query<DocumentRow>(
    `insert into documents (filename, storage_path, status, content_hash)
     values ($1, $2, 'uploaded', $3)
     on conflict (content_hash) do update set
       filename = excluded.filename,
       storage_path = excluded.storage_path,
       status = 'uploaded',
       error_message = null,
       updated_at = now()
     returning *`,
    [input.filename, input.storagePath, input.contentHash],
  );

  return mapDetail(rows[0]);
}

export async function getDocument(db: Queryable, id: string): Promise<DocumentDetail | null> {
  const rows = await db.query<DocumentRow>("select * from documents where id = $1 limit 1", [id]);
  return rows[0] ? mapDetail(rows[0]) : null;
}

export async function listDocuments(db: Queryable): Promise<DocumentSummary[]> {
  const rows = await db.query<DocumentRow>("select * from documents order by created_at desc");
  return rows.map(mapSummary);
}

export async function listReadyDocumentIds(db: Queryable): Promise<string[]> {
  const rows = await db.query<{ id: string }>("select id from documents where status = 'ready' order by created_at desc");
  return rows.map((row) => row.id);
}

export async function markDocumentProcessing(db: Queryable, id: string): Promise<void> {
  await db.query(
    "update documents set status = 'processing', error_message = null, updated_at = now() where id = $1",
    [id],
  );
}

export async function markDocumentReady(db: Queryable, id: string, pageCount: number): Promise<void> {
  await db.query(
    "update documents set status = 'ready', page_count = $1, error_message = null, updated_at = now() where id = $2",
    [pageCount, id],
  );
}

export async function markDocumentFailed(db: Queryable, id: string, errorMessage: string): Promise<void> {
  await db.query(
    "update documents set status = 'failed', error_message = $1, updated_at = now() where id = $2",
    [errorMessage, id],
  );
}

export async function replaceDocumentContent(
  db: Queryable,
  documentId: string,
  pages: DocumentPage[],
  chunks: DocumentChunk[],
): Promise<DocumentChunk[]> {
  await db.query("delete from document_pages where document_id = $1", [documentId]);
  await db.query("delete from document_chunks where document_id = $1", [documentId]);
  await saveDocumentPages(db, documentId, pages);
  return saveDocumentChunks(db, chunks);
}

export async function saveDocumentPages(
  db: Queryable,
  documentId: string,
  pages: DocumentPage[],
): Promise<void> {
  if (pages.length === 0) {
    return;
  }

  await db.query(
    `insert into document_pages (document_id, page_number, display_page_number, text)
     select * from jsonb_to_recordset($1::jsonb)
       as x(document_id uuid, page_number integer, display_page_number integer, text text)`,
    [
      db.json(
        pages.map((page) => ({
          document_id: documentId,
          page_number: page.pageNumber,
          display_page_number: page.displayPageNumber,
          text: page.text,
        })),
      ),
    ],
  );
}

export async function saveDocumentChunks(db: Queryable, chunks: DocumentChunk[]): Promise<DocumentChunk[]> {
  if (chunks.length === 0) {
    return [];
  }

  const rows = await db.query<ChunkRow>(
    `insert into document_chunks
       (document_id, page_start, page_end, display_page_start, display_page_end, content, quote, token_count, metadata)
     select document_id, page_start, page_end, display_page_start, display_page_end, content, quote, token_count, metadata
     from jsonb_to_recordset($1::jsonb)
       as x(
        document_id uuid,
        page_start integer,
        page_end integer,
        display_page_start integer,
        display_page_end integer,
        content text,
        quote text,
        token_count integer,
        metadata jsonb
       )
     returning id, document_id, page_start, page_end, display_page_start, display_page_end, content, quote`,
    [
      db.json(
        chunks.map((chunk) => ({
          document_id: chunk.documentId,
          page_start: chunk.pageStart,
          page_end: chunk.pageEnd,
          display_page_start: chunk.displayPageStart,
          display_page_end: chunk.displayPageEnd,
          content: chunk.content,
          quote: chunk.quote,
          token_count: chunk.tokenCount,
          metadata: (chunk.metadata ?? {}) as JsonObject,
        })),
      ),
    ],
  );

  return rows.map((row) => ({
    id: row.id,
    documentId: row.document_id,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    displayPageStart: row.display_page_start ?? row.page_start,
    displayPageEnd: row.display_page_end ?? row.page_end,
    content: row.content,
    quote: row.quote,
    tokenCount: chunks.find((chunk) => chunk.content === row.content)?.tokenCount ?? 0,
    embedding: chunks.find((chunk) => chunk.content === row.content)?.embedding,
  }));
}

export async function getChunksByIds(db: Queryable, ids: string[]): Promise<import("@/lib/retrieval/types").EvidenceCandidate[]> {
  if (ids.length === 0) {
    return [];
  }

  const rows = await db.query<ChunkRow>(
    `select c.id, c.document_id, d.filename, c.page_start, c.page_end, c.display_page_start, c.display_page_end, c.content, c.quote
     from document_chunks c
     join documents d on d.id = c.document_id
     where c.id = any($1::uuid[])`,
    [ids],
  );

  return rows.map((row) => ({
    id: row.id,
    documentId: row.document_id,
    filename: row.filename,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    displayPageStart: row.display_page_start ?? row.page_start,
    displayPageEnd: row.display_page_end ?? row.page_end,
    content: row.content,
    quote: row.quote,
    score: 0,
  }));
}
