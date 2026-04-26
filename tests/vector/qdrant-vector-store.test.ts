import { describe, expect, it, vi } from "vitest";
import type { VectorChunkInput } from "@/lib/vector/qdrant-vector-store";
import { createQdrantVectorStore } from "@/lib/vector/qdrant-vector-store";

function vectorChunk(input: Partial<VectorChunkInput> & Pick<VectorChunkInput, "id">): VectorChunkInput {
  return {
    documentId: "doc_1",
    filename: "report.pdf",
    pageStart: 1,
    pageEnd: 1,
    displayPageStart: 1,
    displayPageEnd: 1,
    content: "完整 chunk 内容",
    quote: "完整 chunk",
    embedding: [0.1, 0.2],
    ...input,
  };
}

describe("qdrant vector store", () => {
  it("upserts chunk vectors with document metadata", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: vi.fn() });
    const store = createQdrantVectorStore({
      url: "https://qdrant.example",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 768,
      fetcher,
    });

    await store.upsertChunks([
      vectorChunk({
        id: "chunk_1",
        pageStart: 1,
        pageEnd: 2,
        displayPageStart: 10,
        displayPageEnd: 11,
      }),
    ]);

    expect(fetcher).toHaveBeenLastCalledWith("https://qdrant.example/collections/documents/points?wait=true", {
      method: "PUT",
      headers: {
        "api-key": "qdrant-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        points: [
          {
            id: "chunk_1",
            vector: [0.1, 0.2],
            payload: {
              documentId: "doc_1",
              filename: "report.pdf",
              pageStart: 1,
              pageEnd: 2,
              displayPageStart: 10,
              displayPageEnd: 11,
              content: "完整 chunk 内容",
              quote: "完整 chunk",
            },
          },
        ],
      }),
    });
  });

  it("returns vector matches with chunk payload content when Qdrant provides it", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        result: [
          {
            id: "chunk_1",
            score: 0.91,
            payload: {
              documentId: "doc_1",
              filename: "report.pdf",
              pageStart: 1,
              pageEnd: 2,
              displayPageStart: 10,
              displayPageEnd: 11,
              content: "完整 chunk 内容",
              quote: "完整 chunk",
            },
          },
        ],
      }),
    });
    const store = createQdrantVectorStore({
      url: "https://qdrant.example/",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 768,
      fetcher,
    });

    const matches = await store.query([0.1, 0.2], ["doc_1"], 10);

    expect(fetcher).toHaveBeenLastCalledWith("https://qdrant.example/collections/documents/points/search", {
      method: "POST",
      headers: {
        "api-key": "qdrant-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        vector: [0.1, 0.2],
        limit: 10,
        with_payload: true,
        filter: {
          must: [
            {
              key: "documentId",
              match: { any: ["doc_1"] },
            },
          ],
        },
      }),
    });
    expect(matches).toEqual([
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 2,
        displayPageStart: 10,
        displayPageEnd: 11,
        content: "完整 chunk 内容",
        quote: "完整 chunk",
        score: 0.91,
      },
    ]);
  });

  it("splits large vector upserts so each Qdrant payload stays under the request limit", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: vi.fn() });
    const store = createQdrantVectorStore({
      url: "https://qdrant.example",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 3072,
      fetcher,
      maxUpsertPayloadBytes: 1600,
    });

    await store.upsertChunks([
      vectorChunk({ id: "chunk_1", embedding: Array.from({ length: 64 }, (_, index) => index / 100) }),
      vectorChunk({ id: "chunk_2", embedding: Array.from({ length: 64 }, (_, index) => index / 200) }),
      vectorChunk({ id: "chunk_3", embedding: Array.from({ length: 64 }, (_, index) => index / 300) }),
    ]);

    const upsertCalls = fetcher.mock.calls.filter(([url]) => String(url).endsWith("/points?wait=true"));

    expect(upsertCalls.length).toBeGreaterThan(1);
    expect(upsertCalls.flatMap(([, init]) => JSON.parse(String(init.body)).points.map((point: { id: string }) => point.id))).toEqual([
      "chunk_1",
      "chunk_2",
      "chunk_3",
    ]);
    expect(upsertCalls.every(([, init]) => Buffer.byteLength(String(init.body), "utf8") <= 1600)).toBe(true);
  });

  it("queries by vector and filters document ids", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        result: [
          { id: "chunk_1", score: 0.91 },
          { id: 42, score: undefined },
        ],
      }),
    });
    const store = createQdrantVectorStore({
      url: "https://qdrant.example/",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 768,
      fetcher,
    });

    const matches = await store.query([0.1, 0.2], ["doc_1"], 10);

    expect(fetcher).toHaveBeenLastCalledWith("https://qdrant.example/collections/documents/points/search", {
      method: "POST",
      headers: {
        "api-key": "qdrant-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        vector: [0.1, 0.2],
        limit: 10,
        with_payload: true,
        filter: {
          must: [
            {
              key: "documentId",
              match: { any: ["doc_1"] },
            },
          ],
        },
      }),
    });
    expect(matches).toEqual([
      { id: "chunk_1", score: 0.91 },
      { id: "42", score: 0 },
    ]);
  });

  it("deletes stale document vectors by document metadata", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: vi.fn() });
    const store = createQdrantVectorStore({
      url: "http://localhost:6333",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 768,
      fetcher,
    });

    await store.deleteDocumentVectors(["doc_1"]);

    expect(fetcher).toHaveBeenLastCalledWith("http://localhost:6333/collections/documents/points/delete?wait=true", {
      method: "POST",
      headers: {
        "api-key": "qdrant-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        filter: {
          must: [
            {
              key: "documentId",
              match: { any: ["doc_1"] },
            },
          ],
        },
      }),
    });
  });

  it("creates the collection when it does not exist", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404, text: vi.fn().mockResolvedValue("not found") })
      .mockResolvedValueOnce({ ok: true, json: vi.fn() })
      .mockResolvedValueOnce({ ok: true, json: vi.fn() });
    const store = createQdrantVectorStore({
      url: "http://localhost:6333",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 3072,
      fetcher,
    });

    await store.upsertChunks([vectorChunk({ id: "chunk_1" })]);

    expect(fetcher).toHaveBeenNthCalledWith(1, "http://localhost:6333/collections/documents", {
      method: "GET",
      headers: {
        "api-key": "qdrant-key",
        "content-type": "application/json",
      },
    });
    expect(fetcher).toHaveBeenNthCalledWith(2, "http://localhost:6333/collections/documents", {
      method: "PUT",
      headers: {
        "api-key": "qdrant-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        vectors: {
          size: 3072,
          distance: "Cosine",
        },
      }),
    });
  });

  it("adds Qdrant context when the collection check cannot reach the service", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("fetch failed"));
    const store = createQdrantVectorStore({
      url: "http://192.168.3.209:6333",
      apiKey: "qdrant-key",
      collectionName: "documents",
      vectorSize: 768,
      fetcher,
    });

    await expect(store.upsertChunks([vectorChunk({ id: "chunk_1" })])).rejects.toThrow(
      "Qdrant collection check failed: fetch failed",
    );
  });
});
