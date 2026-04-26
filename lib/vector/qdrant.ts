import { getServerEnv } from "@/lib/config/env";
import { createProxyAwareFetch } from "@/lib/network/server-fetch";
import { createQdrantVectorStore } from "@/lib/vector/qdrant-vector-store";

export function createConfiguredVectorStore() {
  const env = getServerEnv();

  return createQdrantVectorStore({
    url: env.QDRANT_URL,
    apiKey: env.QDRANT_API_KEY,
    collectionName: env.QDRANT_COLLECTION_NAME,
    vectorSize: env.EMBEDDING_DIMENSIONS,
    fetcher: createProxyAwareFetch(),
  });
}
