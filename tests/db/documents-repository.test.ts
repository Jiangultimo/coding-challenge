import { describe, expect, it } from "vitest";
import {
  createDocument,
  listDocuments,
  markDocumentFailed,
  markDocumentProcessing,
  markDocumentReady,
  getChunksByIds,
  saveDocumentChunks,
  saveDocumentPages,
} from "@/lib/db/documents-repository";

class FakeDb {
  queries: Array<{ sql: string; params: unknown[] }> = [];
  result: unknown[] = [];

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    this.queries.push({ sql, params });
    return this.result as T[];
  }

  json(value: unknown) {
    return value;
  }
}

describe("documents repository", () => {
  it("creates document records and maps database fields to API fields", async () => {
    const db = new FakeDb();
    db.result = [
      {
        id: "doc_1",
        filename: "report.pdf",
        storage_path: "documents/doc_1.pdf",
        status: "uploaded",
        page_count: null,
        content_hash: "hash",
        error_message: null,
        created_at: "2026-04-24T00:00:00.000Z",
        updated_at: "2026-04-24T00:00:00.000Z",
      },
    ];

    const document = await createDocument(db, {
      filename: "report.pdf",
      storagePath: "documents/doc_1.pdf",
      contentHash: "hash",
    });

    expect(document).toMatchObject({
      id: "doc_1",
      filename: "report.pdf",
      storagePath: "documents/doc_1.pdf",
      status: "uploaded",
      contentHash: "hash",
    });
    expect(db.queries[0]?.sql).toContain("insert into documents");
  });

  it("updates duplicate content records to the latest uploaded storage path", async () => {
    const db = new FakeDb();
    db.result = [
      {
        id: "doc_1",
        filename: "腾讯2025年度报告.pdf",
        storage_path: "doc_1/2025.pdf",
        status: "uploaded",
        page_count: null,
        content_hash: "hash",
        error_message: null,
        created_at: "2026-04-24T00:00:00.000Z",
        updated_at: "2026-04-24T00:00:00.000Z",
      },
    ];

    await createDocument(db, {
      filename: "腾讯2025年度报告.pdf",
      storagePath: "doc_1/2025.pdf",
      contentHash: "hash",
    });

    expect(db.queries[0]?.sql).toContain("storage_path = excluded.storage_path");
    expect(db.queries[0]?.sql).toContain("filename = excluded.filename");
    expect(db.queries[0]?.sql).toContain("status = 'uploaded'");
    expect(db.queries[0]?.params).toEqual(["腾讯2025年度报告.pdf", "doc_1/2025.pdf", "hash"]);
  });

  it("persists status transitions", async () => {
    const db = new FakeDb();

    await markDocumentProcessing(db, "doc_1");
    await markDocumentReady(db, "doc_1", 12);
    await markDocumentFailed(db, "doc_1", "Could not parse PDF");

    expect(db.queries.map((query) => query.params)).toEqual([
      ["doc_1"],
      [12, "doc_1"],
      ["Could not parse PDF", "doc_1"],
    ]);
  });

  it("saves pages and chunks in batch queries without persisting embeddings in Postgres", async () => {
    const db = new FakeDb();

    await saveDocumentPages(db, "doc_1", [
      { pageNumber: 1, displayPageNumber: 1, text: "第一页" },
      { pageNumber: 2, displayPageNumber: 2, text: "第二页" },
    ]);
    await saveDocumentChunks(db, [
      {
        documentId: "doc_1",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "收入为人民币6,604亿元",
        quote: "收入为人民币6,604亿元",
        tokenCount: 14,
        embedding: [0.1, 0.2],
      },
    ]);

    expect(db.queries[0]?.sql).toContain("insert into document_pages");
    expect(db.queries[1]?.sql).toContain("insert into document_chunks");
    expect(db.queries[0]?.params[0]).toEqual([
      { document_id: "doc_1", page_number: 1, display_page_number: 1, text: "第一页" },
      { document_id: "doc_1", page_number: 2, display_page_number: 2, text: "第二页" },
    ]);
    expect(db.queries[1]?.params[0]).toEqual([
      expect.objectContaining({
        document_id: "doc_1",
        display_page_start: 1,
        display_page_end: 1,
        content: "收入为人民币6,604亿元",
        metadata: {},
      }),
    ]);
    expect(db.queries[1]?.sql).not.toContain("embedding");
    expect(JSON.stringify(db.queries[1]?.params[0])).not.toContain("[0.1,0.2]");
  });

  it("lists documents ordered by newest first", async () => {
    const db = new FakeDb();
    db.result = [
      {
        id: "doc_1",
        filename: "report.pdf",
        storage_path: "documents/doc_1.pdf",
        status: "ready",
        page_count: 20,
        content_hash: "hash",
        error_message: null,
        created_at: "2026-04-24T00:00:00.000Z",
        updated_at: "2026-04-24T00:00:00.000Z",
      },
    ];

    const documents = await listDocuments(db);

    expect(documents).toHaveLength(1);
    expect(documents[0]).toMatchObject({ id: "doc_1", pageCount: 20 });
    expect(db.queries[0]?.sql).toContain("order by created_at desc");
  });

  it("loads chunks by ids preserving repository fields", async () => {
    const db = new FakeDb();
    db.result = [
      {
        id: "chunk_1",
        document_id: "doc_1",
        filename: "report.pdf",
        page_start: 1,
        page_end: 1,
        display_page_start: 1,
        display_page_end: 1,
        content: "收入",
        quote: "收入",
      },
    ];

    const chunks = await getChunksByIds(db, ["chunk_1"]);

    expect(db.queries[0]?.sql).toContain("where c.id = any($1::uuid[])");
    expect(db.queries[0]?.params).toEqual([["chunk_1"]]);
    expect(chunks).toEqual([
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "收入",
        quote: "收入",
        score: 0,
      },
    ]);
  });
});
