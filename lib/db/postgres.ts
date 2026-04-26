import postgres from "postgres";
import { getServerEnv } from "@/lib/config/env";
import { describeError, logger as defaultLogger } from "@/lib/logging/logger";
import type { AppLogger } from "@/lib/logging/logger";

type JsonValue =
  | null
  | string
  | number
  | boolean
  | Date
  | readonly JsonValue[]
  | { toJSON(): unknown }
  | { readonly [key: string | number]: undefined | JsonValue | ((...args: never[]) => unknown) };

export interface Queryable {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  json(value: JsonValue): unknown;
}

export function createPostgresClient(
  connectionString = buildPostgresConnectionString(getServerEnv()),
  logger: AppLogger = defaultLogger,
): Queryable {
  const endpoint = describePostgresEndpoint(connectionString);
  const sql = postgres(connectionString, {
    connect_timeout: 10,
    prepare: false,
  });

  return {
    async query<T>(statement: string, params: unknown[] = []) {
      const startedAt = logger.now();
      try {
        return (await sql.unsafe(statement, params as never[])) as T[];
      } catch (error) {
        logger.error("postgres.query.failed", {
          ...endpoint,
          durationMs: logger.now() - startedAt,
          error: describeError(error),
        });
        throw error;
      }
    },
    json(value) {
      return sql.json(value);
    },
  };
}

export function buildPostgresConnectionString(env: {
  POSTGRES_HOST: string;
  POSTGRES_PORT: string | number;
  POSTGRES_USER: string;
  POSTGRES_PASSWORD: string;
  POSTGRES_DATABASE: string;
}): string {
  const url = new URL("postgresql://localhost");
  url.hostname = env.POSTGRES_HOST;
  url.port = String(env.POSTGRES_PORT);
  url.username = env.POSTGRES_USER;
  url.password = env.POSTGRES_PASSWORD;
  url.pathname = `/${env.POSTGRES_DATABASE}`;

  return url.toString();
}

export function describePostgresEndpoint(connectionString: string): { host?: string; port?: string } {
  try {
    const url = new URL(connectionString);
    return {
      host: url.hostname,
      port: url.port || undefined,
    };
  } catch {
    return {};
  }
}
