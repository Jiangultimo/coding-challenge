import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/lib/config/env";

const validEnv = {
  POSTGRES_HOST: "localhost",
  POSTGRES_PORT: "5432",
  POSTGRES_USER: "document_analyzer",
  POSTGRES_PASSWORD: "document_analyzer",
  POSTGRES_DATABASE: "document_analyzer",
  PDF_STORAGE_DIR: "storage/pdfs",
  LLM_API_KEY: "llm-key",
  LLM_BASE_URL: "https://llm.example/v1",
  LLM_CHAT_MODEL: "chat-model",
  LLM_EMBEDDING_MODEL: "embedding-model",
  EMBEDDING_DIMENSIONS: "3072",
  LLM_EMBEDDING_BATCH_SIZE: "64",
  JINA_API_KEY: "jina-key",
  JINA_RERANK_MODEL: "jina-reranker-v3",
  QDRANT_URL: "https://qdrant.example",
  QDRANT_API_KEY: "qdrant-key",
  QDRANT_COLLECTION_NAME: "document-analyzer",
};

describe("server env parsing", () => {
  it("documents 3072 as the example embedding dimension", () => {
    const exampleEnv = readFileSync(".env.example", "utf8");

    expect(exampleEnv).toContain("POSTGRES_HOST=localhost");
    expect(exampleEnv).toContain("POSTGRES_USER=document_analyzer");
    expect(exampleEnv).toContain("POSTGRES_DATABASE=document_analyzer");
    expect(exampleEnv).toContain("PDF_STORAGE_DIR=storage/pdfs");
    expect(exampleEnv).toContain("LLM_EMBEDDING_MODEL=text-embedding-3-large");
    expect(exampleEnv).toContain("JINA_API_KEY=");
    expect(exampleEnv).toContain("JINA_RERANK_MODEL=jina-reranker-v3");
    expect(exampleEnv).toContain("EMBEDDING_DIMENSIONS=3072");
    expect(exampleEnv).not.toContain("DATABASE_URL=");
  });

  it("coerces embedding dimensions to a number", () => {
    const env = parseServerEnv(validEnv);

    expect("EMBEDDING_DIMENSIONS" in env).toBe(true);
    if (!("EMBEDDING_DIMENSIONS" in env)) {
      throw new Error("Expected valid env");
    }
    expect(env.EMBEDDING_DIMENSIONS).toBe(3072);
  });

  it("coerces optional embedding batch size to a number", () => {
    const env = parseServerEnv(validEnv);

    expect("LLM_EMBEDDING_BATCH_SIZE" in env).toBe(true);
    if (!("LLM_EMBEDDING_BATCH_SIZE" in env)) {
      throw new Error("Expected valid env");
    }
    expect(env.LLM_EMBEDDING_BATCH_SIZE).toBe(64);
  });

  it("reports every missing required variable without exposing secret values", () => {
    const result = parseServerEnv({});

    expect(result).toEqual({
      missing: [
        "POSTGRES_HOST",
        "POSTGRES_PORT",
        "POSTGRES_USER",
        "POSTGRES_PASSWORD",
        "POSTGRES_DATABASE",
        "PDF_STORAGE_DIR",
        "LLM_API_KEY",
        "LLM_BASE_URL",
        "LLM_CHAT_MODEL",
        "LLM_EMBEDDING_MODEL",
        "EMBEDDING_DIMENSIONS",
        "JINA_API_KEY",
        "JINA_RERANK_MODEL",
        "QDRANT_URL",
        "QDRANT_API_KEY",
        "QDRANT_COLLECTION_NAME",
      ],
    });
  });

  it("rejects unsupported embedding dimensions", () => {
    const result = parseServerEnv({ ...validEnv, EMBEDDING_DIMENSIONS: "1024" });

    expect(result).toEqual({ invalid: ["EMBEDDING_DIMENSIONS"] });
  });
});
