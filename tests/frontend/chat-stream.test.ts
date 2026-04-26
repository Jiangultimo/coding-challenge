import { describe, expect, it } from "vitest";
import { parseSseMessages } from "@/queries/chat";

describe("chat stream client", () => {
  it("parses SSE messages across network chunks", () => {
    const messages = parseSseMessages([
      'event: delta\ndata: {"type":"delta","text":"你',
      '好"}\n\nevent: complete\ndata: {"type":"complete","answer":{"answer":"你好","citations":[],"supported":true}}\n\n',
    ]);

    expect(messages).toEqual([
      { type: "delta", text: "你好" },
      { type: "complete", answer: { answer: "你好", citations: [], supported: true } },
    ]);
  });
});
