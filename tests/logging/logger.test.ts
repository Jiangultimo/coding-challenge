import { describe, expect, it, vi } from "vitest";
import { createLogger, redactLogContext, timed } from "@/lib/logging/logger";

describe("logger", () => {
  it("redacts secrets from structured log context", () => {
    expect(
      redactLogContext({
        documentId: "doc_1",
        apiKey: "secret",
        nested: {
          authorization: "Bearer secret",
          value: "safe",
        },
      }),
    ).toEqual({
      documentId: "doc_1",
      apiKey: "[redacted]",
      nested: {
        authorization: "[redacted]",
        value: "safe",
      },
    });
  });

  it("writes structured events through pino without leaking secrets", () => {
    const info = vi.fn();
    const logger = createLogger({
      pinoLogger: { info } as never,
    });

    logger.info("document.upload.received", {
      documentId: "doc_1",
      filename: "report.pdf",
      apiKey: "secret",
    });

    expect(info).toHaveBeenCalledWith(
      {
        event: "document.upload.received",
        documentId: "doc_1",
        filename: "report.pdf",
        apiKey: "[redacted]",
      },
      "document.upload.received",
    );
  });

  it("logs operation duration and status", async () => {
    const info = vi.fn();
    const logger = createLogger({
      pinoLogger: { info } as never,
      now: vi.fn().mockReturnValueOnce(100).mockReturnValueOnce(175),
    });

    await timed(logger, "document.ingestion.extract", { documentId: "doc_1" }, async () => "ok");

    expect(info).toHaveBeenCalledWith(
      {
        event: "document.ingestion.extract.completed",
        documentId: "doc_1",
        durationMs: 75,
      },
      "document.ingestion.extract.completed",
    );
  });
});
