import { describe, expect, it } from "vitest";
import { encodeSseEvent } from "@/lib/api/sse";

describe("SSE helpers", () => {
  it("serializes named events with JSON data", () => {
    expect(encodeSseEvent("delta", { type: "delta", text: "你好" })).toBe(
      'event: delta\ndata: {"type":"delta","text":"你好"}\n\n',
    );
  });
});
