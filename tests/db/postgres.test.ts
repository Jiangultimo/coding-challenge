import { describe, expect, it } from "vitest";
import { buildPostgresConnectionString, describePostgresEndpoint } from "@/lib/db/postgres";

describe("postgres client helpers", () => {
  it("describes postgres endpoints without exposing credentials", () => {
    expect(
      describePostgresEndpoint(
        "postgresql://jiangultimo:Jiang1955.com@192.168.3.209:5432/codechallenge",
      ),
    ).toEqual({
      host: "192.168.3.209",
      port: "5432",
    });
  });

  it("builds a connection string from postgres environment variables", () => {
    const connectionString = buildPostgresConnectionString({
      POSTGRES_HOST: "192.168.3.209",
      POSTGRES_PORT: "5432",
      POSTGRES_USER: "jiangultimo",
      POSTGRES_PASSWORD: "Jiang1955.com",
      POSTGRES_DATABASE: "codechallenge",
    });

    expect(connectionString).toBe("postgresql://jiangultimo:Jiang1955.com@192.168.3.209:5432/codechallenge");
  });
});
