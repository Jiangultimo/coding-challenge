import { describe, expect, it } from "vitest";
import { apiError, created, handleRouteError, ok } from "@/lib/api/responses";

describe("api response helpers", () => {
  it("wraps successful data in a data envelope", async () => {
    const response = ok({ id: "doc_1" });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ data: { id: "doc_1" } });
  });

  it("returns 201 and Location for created resources", async () => {
    const response = created({ id: "doc_1" }, "/api/v1/documents/doc_1");
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe("/api/v1/documents/doc_1");
    expect(body).toEqual({ data: { id: "doc_1" } });
  });

  it("wraps errors in a stable error envelope", async () => {
    const response = apiError(422, "validation_error", "Request validation failed", [
      { field: "file", message: "PDF file is required", code: "required" },
    ]);
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body).toEqual({
      error: {
        code: "validation_error",
        message: "Request validation failed",
        details: [{ field: "file", message: "PDF file is required", code: "required" }],
      },
    });
  });

  it("returns an actionable setup error when required database tables are missing", async () => {
    const response = handleRouteError({
      code: "42P01",
      message: 'relation "documents" does not exist',
    });
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      error: {
        code: "database_not_initialized",
        message: "Database schema is not initialized. Run db/migrations/0001_initial.sql in PostgreSQL.",
      },
    });
  });
});
