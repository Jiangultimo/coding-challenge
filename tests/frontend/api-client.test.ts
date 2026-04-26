import { describe, expect, it } from "vitest";
import { ApiClientError, parseApiResponse } from "@/queries/api-client";

describe("api client", () => {
  it("returns data envelopes", async () => {
    const response = new Response(JSON.stringify({ data: { id: "doc_1" } }), { status: 200 });

    await expect(parseApiResponse(response)).resolves.toEqual({ id: "doc_1" });
  });

  it("throws API errors with stable code and message", async () => {
    const response = new Response(
      JSON.stringify({ error: { code: "validation_error", message: "Request validation failed" } }),
      { status: 422 },
    );

    await expect(parseApiResponse(response)).rejects.toMatchObject({
      code: "validation_error",
      message: "Request validation failed",
      status: 422,
    } satisfies Partial<ApiClientError>);
  });
});
