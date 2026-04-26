import { describe, expect, it } from "vitest";
import {
  appendTypewriterText,
  createPendingAssistantMessage,
  createCitationListItems,
  scrollConversationToBottom,
  shouldShowAssistantLoading,
} from "@/features/chat/chat-panel";
import type { Citation } from "@/lib/types";

describe("chat panel presentation helpers", () => {
  it("marks a new assistant message as loading before stream text arrives", () => {
    const message = createPendingAssistantMessage();

    expect(shouldShowAssistantLoading(message)).toBe(true);
  });

  it("appends typewriter text in bounded chunks", () => {
    expect(appendTypewriterText("你", "好世界", 2)).toEqual({ content: "你好世", rest: "界" });
  });

  it("keeps citations as an ordered list for full source review", () => {
    const citations: Citation[] = [
      { documentId: "doc_1", filename: "annual-report.pdf", page: 3, physicalPage: 4, quote: "收入增长" },
      { documentId: "doc_1", filename: "annual-report.pdf", page: 8, physicalPage: 9, quote: "利润改善" },
      { documentId: "doc_2", filename: "memo.pdf", page: 1, physicalPage: 1, quote: "风险说明" },
    ];

    expect(createCitationListItems(citations)).toEqual([
      {
        key: "doc_1:3:0",
        filename: "annual-report.pdf",
        documentId: "doc_1",
        page: 3,
        physicalPage: 4,
        quote: "收入增长",
        citation: citations[0],
      },
      {
        key: "doc_1:8:1",
        filename: "annual-report.pdf",
        documentId: "doc_1",
        page: 8,
        physicalPage: 9,
        quote: "利润改善",
        citation: citations[1],
      },
      {
        key: "doc_2:1:2",
        filename: "memo.pdf",
        documentId: "doc_2",
        page: 1,
        physicalPage: 1,
        quote: "风险说明",
        citation: citations[2],
      },
    ]);
  });

  it("scrolls the conversation container to the bottom", () => {
    const container = { scrollTop: 0, scrollHeight: 1200 } as HTMLDivElement;

    scrollConversationToBottom(container);

    expect(container.scrollTop).toBe(1200);
  });
});
