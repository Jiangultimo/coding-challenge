import { describe, expect, it } from "vitest";
import { getDocumentsRefetchInterval, hasUnfinishedDocuments } from "@/queries/documents";
import type { DocumentSummary } from "@/lib/types";

function documentSummary(status: DocumentSummary["status"]): DocumentSummary {
  return {
    id: `doc_${status}`,
    filename: `${status}.pdf`,
    status,
    pageCount: status === "ready" ? 10 : null,
    createdAt: "2026-04-25T00:00:00.000Z",
    updatedAt: "2026-04-25T00:00:00.000Z",
  };
}

describe("documents query polling", () => {
  it("continues polling after reload when fetched documents are unfinished", () => {
    expect(getDocumentsRefetchInterval([documentSummary("processing")])).toBe(2500);
    expect(getDocumentsRefetchInterval([documentSummary("uploaded")])).toBe(2500);
  });

  it("stops polling when every fetched document is terminal", () => {
    expect(hasUnfinishedDocuments([documentSummary("ready"), documentSummary("failed")])).toBe(false);
    expect(getDocumentsRefetchInterval([documentSummary("ready"), documentSummary("failed")])).toBe(false);
  });
});
