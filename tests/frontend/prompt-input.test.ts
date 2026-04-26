import { describe, expect, it } from "vitest";
import { shouldSubmitPromptFromKey } from "@/components/ai-elements/prompt-input";

describe("prompt input keyboard behavior", () => {
  it("submits on Enter", () => {
    expect(shouldSubmitPromptFromKey({ key: "Enter", shiftKey: false, isComposing: false })).toBe(true);
  });

  it("keeps Shift+Enter available for new lines", () => {
    expect(shouldSubmitPromptFromKey({ key: "Enter", shiftKey: true, isComposing: false })).toBe(false);
  });

  it("does not submit while composing IME text", () => {
    expect(shouldSubmitPromptFromKey({ key: "Enter", shiftKey: false, isComposing: true })).toBe(false);
  });
});
