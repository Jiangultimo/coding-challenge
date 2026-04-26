import { z } from "zod";

const requiredEnvKeys = [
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
] as const;

const envSchema = z.object({
  POSTGRES_HOST: z.string().min(1),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DATABASE: z.string().min(1),
  PDF_STORAGE_DIR: z.string().min(1),
  LLM_API_KEY: z.string().min(1),
  LLM_BASE_URL: z.string().url(),
  LLM_CHAT_MODEL: z.string().min(1),
  LLM_EMBEDDING_MODEL: z.string().min(1),
  EMBEDDING_DIMENSIONS: z.coerce.number().refine((value) => [768, 1536, 3072].includes(value)),
  LLM_EMBEDDING_BATCH_SIZE: z.coerce.number().int().positive().default(32),
  JINA_API_KEY: z.string().min(1),
  JINA_RERANK_MODEL: z.string().min(1).default("jina-reranker-v3"),
  QDRANT_URL: z.string().url(),
  QDRANT_API_KEY: z.string().min(1),
  QDRANT_COLLECTION_NAME: z.string().min(1),
});

export type ServerEnv = z.infer<typeof envSchema>;

export type EnvParseResult =
  | ServerEnv
  | {
      missing?: string[];
      invalid?: string[];
    };

export function parseServerEnv(source: Record<string, string | undefined>): EnvParseResult {
  const missing = requiredEnvKeys.filter((key) => !source[key]);

  if (missing.length > 0) {
    return { missing: [...missing] };
  }

  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    return {
      invalid: parsed.error.issues.map((issue) => issue.path.join(".")),
    };
  }

  return parsed.data;
}

export function getServerEnv(): ServerEnv {
  const result = parseServerEnv(process.env);

  if (isEnvParseFailure(result)) {
    const missing = result.missing?.join(", ");
    const invalid = result.invalid?.join(", ");
    throw new Error(
      `Invalid environment configuration.${missing ? ` Missing: ${missing}.` : ""}${
        invalid ? ` Invalid: ${invalid}.` : ""
      }`,
    );
  }

  return result;
}

function isEnvParseFailure(result: EnvParseResult): result is { missing?: string[]; invalid?: string[] } {
  return "missing" in result || "invalid" in result;
}
