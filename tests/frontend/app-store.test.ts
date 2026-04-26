import { describe, expect, it } from "vitest";
import { useAppStore } from "@/stores/app-store";

describe("app store", () => {
  it("tracks the active document", () => {
    useAppStore.getState().setActiveDocumentId("doc_1");

    expect(useAppStore.getState().activeDocumentId).toBe("doc_1");
  });
});
