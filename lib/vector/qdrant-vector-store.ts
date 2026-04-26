import { describeError, logger } from "@/lib/logging/logger";

export interface VectorChunkInput {
  id: string;
  documentId: string;
  filename?: string;
  pageStart: number;
  pageEnd: number;
  displayPageStart: number;
  displayPageEnd: number;
  content: string;
  quote: string;
  embedding?: number[];
}

export interface VectorMatch {
  id: string;
  score: number;
  documentId?: string;
  filename?: string;
  pageStart?: number;
  pageEnd?: number;
  displayPageStart?: number;
  displayPageEnd?: number;
  content?: string;
  quote?: string;
}

type Fetcher = (input: string, init: RequestInit) => Promise<{ ok: boolean; status?: number; text?: () => Promise<string>; json?: () => Promise<unknown> }>;

interface QdrantVectorStoreOptions {
  url: string;
  apiKey: string;
  collectionName: string;
  vectorSize: number;
  fetcher?: Fetcher;
  maxUpsertPayloadBytes?: number;
}

interface QdrantChunkPayload {
  documentId?: unknown;
  filename?: unknown;
  pageStart?: unknown;
  pageEnd?: unknown;
  displayPageStart?: unknown;
  displayPageEnd?: unknown;
  content?: unknown;
  quote?: unknown;
}

interface QdrantSearchResult {
  result?: Array<{ id: string | number; score?: number; payload?: QdrantChunkPayload | null }>;
}

interface QdrantPoint {
  id: string;
  vector: number[];
  payload: {
    documentId: string;
    filename?: string;
    pageStart: number;
    pageEnd: number;
    displayPageStart: number;
    displayPageEnd: number;
    content: string;
    quote: string;
  };
}

const DEFAULT_MAX_UPSERT_PAYLOAD_BYTES = 24 * 1024 * 1024;

export function createQdrantVectorStore(options: QdrantVectorStoreOptions) {
  const baseUrl = options.url.replace(/\/+$/, "");
  const fetcher = options.fetcher ?? fetch;
  const maxUpsertPayloadBytes = options.maxUpsertPayloadBytes ?? DEFAULT_MAX_UPSERT_PAYLOAD_BYTES;
  let collectionReady = false;

  return {
    async upsertChunks(chunks: VectorChunkInput[]): Promise<void> {
      const points = chunks
        .filter((chunk): chunk is VectorChunkInput & { embedding: number[] } => Boolean(chunk.embedding))
        .map((chunk) => ({
          id: chunk.id,
          vector: chunk.embedding,
          payload: createChunkPayload(chunk),
        }));

      if (points.length === 0) {
        logger.info("qdrant.upsert.skipped", {
          collectionName: options.collectionName,
          reason: "no_points",
        });
        return;
      }

      await ensureCollection();
      logger.info("qdrant.upsert.started", {
        collectionName: options.collectionName,
        pointCount: points.length,
      });
      const batches = createUpsertBatches(points, maxUpsertPayloadBytes);

      for (const [index, batch] of batches.entries()) {
        await requestQdrant(fetcher, `${baseUrl}/collections/${options.collectionName}/points?wait=true`, options.apiKey, {
          method: "PUT",
          body: JSON.stringify({ points: batch }),
        });
        logger.info("qdrant.upsert.batch_completed", {
          collectionName: options.collectionName,
          batchIndex: index + 1,
          batchCount: batches.length,
          pointCount: batch.length,
        });
      }

      logger.info("qdrant.upsert.completed", {
        collectionName: options.collectionName,
        pointCount: points.length,
        batchCount: batches.length,
      });
    },

    async query(embedding: number[], documentIds: string[], limit: number): Promise<VectorMatch[]> {
      await ensureCollection();
      logger.info("qdrant.query.started", {
        collectionName: options.collectionName,
        documentCount: documentIds.length,
        limit,
        vectorDimensions: embedding.length,
      });
      const response = await requestQdrant(
        fetcher,
        `${baseUrl}/collections/${options.collectionName}/points/search`,
        options.apiKey,
        {
          method: "POST",
          body: JSON.stringify({
            vector: embedding,
            limit,
            with_payload: true,
            ...(documentIds.length > 0 ? { filter: createDocumentFilter(documentIds) } : {}),
          }),
        },
      );
      const body = (await response.json?.()) as QdrantSearchResult | undefined;
      const matches = (body?.result ?? []).map(mapSearchResult);

      logger.info("qdrant.query.completed", {
        collectionName: options.collectionName,
        matchCount: matches.length,
      });
      return matches;
    },

    async deleteDocumentVectors(documentIds: string[]): Promise<void> {
      if (documentIds.length === 0) {
        return;
      }

      await ensureCollection();
      logger.info("qdrant.delete.started", {
        collectionName: options.collectionName,
        documentCount: documentIds.length,
      });
      await requestQdrant(
        fetcher,
        `${baseUrl}/collections/${options.collectionName}/points/delete?wait=true`,
        options.apiKey,
        {
          method: "POST",
          body: JSON.stringify({ filter: createDocumentFilter(documentIds) }),
        },
      );
      logger.info("qdrant.delete.completed", {
        collectionName: options.collectionName,
        documentCount: documentIds.length,
      });
    },
  };

  async function ensureCollection(): Promise<void> {
    if (collectionReady) {
      return;
    }

    let response: Awaited<ReturnType<Fetcher>>;

    try {
      response = await fetcher(`${baseUrl}/collections/${options.collectionName}`, {
        method: "GET",
        headers: createHeaders(options.apiKey),
      });
    } catch (error) {
      const message = describeError(error);
      logger.error("qdrant.collection.check_failed", {
        collectionName: options.collectionName,
        url: `${baseUrl}/collections/${options.collectionName}`,
        error: message,
      });
      throw new Error(`Qdrant collection check failed: ${message}`);
    }

    if (response.ok) {
      collectionReady = true;
      logger.info("qdrant.collection.ready", {
        collectionName: options.collectionName,
        created: false,
      });
      return;
    }

    if (response.status !== 404) {
      const text = await response.text?.();
      throw new Error(`Qdrant collection check failed${response.status ? ` with status ${response.status}` : ""}${text ? `: ${text}` : ""}`);
    }

    await requestQdrant(fetcher, `${baseUrl}/collections/${options.collectionName}`, options.apiKey, {
      method: "PUT",
      body: JSON.stringify({
        vectors: {
          size: options.vectorSize,
          distance: "Cosine",
        },
      }),
    });
    collectionReady = true;
    logger.info("qdrant.collection.ready", {
      collectionName: options.collectionName,
      created: true,
      vectorSize: options.vectorSize,
    });
  }
}

function createChunkPayload(chunk: VectorChunkInput): QdrantPoint["payload"] {
  return {
    documentId: chunk.documentId,
    ...(chunk.filename ? { filename: chunk.filename } : {}),
    pageStart: chunk.pageStart,
    pageEnd: chunk.pageEnd,
    displayPageStart: chunk.displayPageStart,
    displayPageEnd: chunk.displayPageEnd,
    content: chunk.content,
    quote: chunk.quote,
  };
}

function mapSearchResult(match: NonNullable<QdrantSearchResult["result"]>[number]): VectorMatch {
  const payload = match.payload;
  const score = match.score ?? 0;
  const id = String(match.id);

  if (!isCompleteChunkPayload(payload)) {
    return { id, score };
  }

  return {
    id,
    score,
    documentId: payload.documentId,
    ...(payload.filename ? { filename: payload.filename } : {}),
    pageStart: payload.pageStart,
    pageEnd: payload.pageEnd,
    displayPageStart: payload.displayPageStart,
    displayPageEnd: payload.displayPageEnd,
    content: payload.content,
    quote: payload.quote,
  };
}

function isCompleteChunkPayload(payload: QdrantChunkPayload | null | undefined): payload is {
  documentId: string;
  filename?: string;
  pageStart: number;
  pageEnd: number;
  displayPageStart: number;
  displayPageEnd: number;
  content: string;
  quote: string;
} {
  return (
    typeof payload?.documentId === "string" &&
    (payload.filename === undefined || typeof payload.filename === "string") &&
    typeof payload.pageStart === "number" &&
    typeof payload.pageEnd === "number" &&
    typeof payload.displayPageStart === "number" &&
    typeof payload.displayPageEnd === "number" &&
    typeof payload.content === "string" &&
    typeof payload.quote === "string"
  );
}

function createUpsertBatches(points: QdrantPoint[], maxPayloadBytes: number): QdrantPoint[][] {
  const batches: QdrantPoint[][] = [];
  let currentBatch: QdrantPoint[] = [];
  let currentBytes = Buffer.byteLength(JSON.stringify({ points: [] }), "utf8");

  for (const point of points) {
    const pointBytes = estimatePointPayloadBytes(point);
    const separatorBytes = currentBatch.length > 0 ? 1 : 0;

    if (currentBatch.length > 0 && currentBytes + pointBytes + separatorBytes > maxPayloadBytes) {
      batches.push(currentBatch);
      currentBatch = [];
      currentBytes = Buffer.byteLength(JSON.stringify({ points: [] }), "utf8");
    }

    currentBatch.push(point);
    currentBytes += pointBytes + (currentBatch.length > 1 ? 1 : 0);
  }

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  return batches;
}

function estimatePointPayloadBytes(point: QdrantPoint): number {
  return Buffer.byteLength(JSON.stringify(point), "utf8");
}

function createDocumentFilter(documentIds: string[]) {
  return {
    must: [
      {
        key: "documentId",
        match: { any: documentIds },
      },
    ],
  };
}

async function requestQdrant(fetcher: Fetcher, url: string, apiKey: string, init: RequestInit) {
  let response: Awaited<ReturnType<Fetcher>>;

  try {
    response = await fetcher(url, {
      ...init,
      headers: createHeaders(apiKey),
    });
  } catch (error) {
    logger.error("qdrant.request.failed", {
      method: init.method ?? "GET",
      url: redactQdrantUrl(url),
      error: describeError(error),
    });
    throw error;
  }

  if (!response.ok) {
    const text = await response.text?.();
    logger.error("qdrant.request.failed", {
      method: init.method ?? "GET",
      url: redactQdrantUrl(url),
      status: response.status,
      responseBody: text?.slice(0, 500),
    });
    throw new Error(`Qdrant request failed${response.status ? ` with status ${response.status}` : ""}${text ? `: ${text}` : ""}`);
  }

  return response;
}

function redactQdrantUrl(url: string): string {
  const parsed = new URL(url);
  return `${parsed.origin}${parsed.pathname}${parsed.search}`;
}

function createHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };

  if (apiKey) {
    headers["api-key"] = apiKey;
  }

  return headers;
}
