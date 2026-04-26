"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ChatAnswer } from "@/lib/types";
import type { Citation } from "@/lib/types";
import { Conversation } from "@/components/ai-elements/conversation";
import { Message } from "@/components/ai-elements/message";
import { PromptInput } from "@/components/ai-elements/prompt-input";
import { Response } from "@/components/ai-elements/response";
import { Card } from "@/components/ui/card";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { streamQuestion } from "@/queries/chat";
import { useAppStore } from "@/stores/app-store";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  answer?: ChatAnswer;
  status?: "loading" | "streaming" | "complete";
  queuedContent?: string;
}

export function ChatPanel({ onCitationClick }: { onCitationClick?: (citation: Citation) => void }) {
  const conversationRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTransitioning, startTransition] = useTransition();
  const draftQuestion = useAppStore((state) => state.draftQuestion);
  const setDraftQuestion = useAppStore((state) => state.setDraftQuestion);
  const activeDocumentId = useAppStore((state) => state.activeDocumentId);

  useEffect(() => {
    if (!messages.some((message) => message.role === "assistant" && message.queuedContent)) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      startTransition(() => {
        setMessages((current) => tickAssistantTypewriter(current));
      });
    }, 24);

    return () => window.clearTimeout(timeoutId);
  }, [messages, startTransition]);

  useEffect(() => {
    scrollConversationToBottom(conversationRef.current);
  }, [messages, streamError, isStreaming, isTransitioning]);

  async function submitQuestion() {
    const question = draftQuestion.trim();
    if (!question) {
      return;
    }

    setDraftQuestion("");
    setStreamError(null);
    setIsStreaming(true);
    setMessages((current) => [...current, { role: "user", content: question }, createPendingAssistantMessage()]);

    try {
      await streamQuestion(
        { question, documentIds: activeDocumentId ? [activeDocumentId] : [] },
        {
          onMessage(message) {
            if (message.type === "delta") {
              startTransition(() => {
                setMessages((current) => queueLastAssistantMessage(current, message.text));
              });
            }

            if (message.type === "complete") {
              startTransition(() => {
                setMessages((current) => completeLastAssistantMessage(current, message.answer));
              });
            }

            if (message.type === "error") {
              setStreamError(message.message);
            }
          },
        },
      );
    } catch (error) {
      setStreamError(error instanceof Error ? error.message : "请求失败，请稍后重试。");
    } finally {
      setIsStreaming(false);
    }
  }

  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden p-4">
      <div className="mb-3 shrink-0 border-b border-[var(--color-line)] pb-3">
        <h2 className="font-display text-[24px] leading-none tracking-[-0.03em]">提问</h2>
      </div>
      <Conversation ref={conversationRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
        {messages.map((message, index) => (
          <Message key={`${message.role}-${index}`} role={message.role}>
            {message.answer ? (
              <Response
                answer={message.answer.answer}
                citations={message.answer.citations}
                onCitationClick={onCitationClick}
              />
            ) : shouldShowAssistantLoading(message) ? (
              <AssistantLoading />
            ) : (
              <TypewriterText text={message.content} active={message.status === "streaming"} />
            )}
          </Message>
        ))}
        {streamError ? <p className="text-sm text-[var(--color-error)]">{streamError}</p> : null}
      </Conversation>
      <div className="mt-3 shrink-0">
        <PromptInput
          value={draftQuestion}
          disabled={isStreaming || isTransitioning}
          onChange={setDraftQuestion}
          onSubmit={submitQuestion}
        />
      </div>
    </Card>
  );
}

function AssistantLoading() {
  return <LoadingIndicator className="text-[14px]" label="正在检索文档并组织回答..." />;
}

function TypewriterText({ text, active }: { text: string; active: boolean }) {
  return (
    <p>
      {text}
      {active ? <span className="ml-0.5 inline-block h-4 w-1 translate-y-0.5 animate-pulse bg-[var(--color-ink)]" /> : null}
    </p>
  );
}

export function createPendingAssistantMessage(): ChatMessage {
  return { role: "assistant", content: "", status: "loading", queuedContent: "" };
}

export function shouldShowAssistantLoading(message: ChatMessage): boolean {
  return message.role === "assistant" && message.status === "loading" && message.content.length === 0;
}

function queueLastAssistantMessage(messages: ChatMessage[], text: string): ChatMessage[] {
  const next = [...messages];
  const index = findLastAssistantIndex(next);

  if (index < 0) {
    return [...next, { role: "assistant", content: "", status: "streaming", queuedContent: text }];
  }

  next[index] = {
    ...next[index],
    status: "streaming",
    queuedContent: `${next[index].queuedContent ?? ""}${text}`,
  };

  return next;
}

function tickAssistantTypewriter(messages: ChatMessage[]): ChatMessage[] {
  const next = [...messages];
  const index = findLastAssistantIndex(next);

  if (index < 0 || !next[index].queuedContent) {
    return messages;
  }

  const typed = appendTypewriterText(next[index].content, next[index].queuedContent ?? "", 3);
  next[index] = {
    ...next[index],
    content: typed.content,
    queuedContent: typed.rest,
    status: typed.rest ? "streaming" : next[index].status,
  };

  return next;
}

export function appendTypewriterText(content: string, queuedContent: string, chunkSize: number): { content: string; rest: string } {
  const nextChunk = queuedContent.slice(0, chunkSize);

  return {
    content: `${content}${nextChunk}`,
    rest: queuedContent.slice(nextChunk.length),
  };
}

function completeLastAssistantMessage(messages: ChatMessage[], answer: ChatAnswer): ChatMessage[] {
  const next = [...messages];
  const index = findLastAssistantIndex(next);

  if (index < 0) {
    return [...next, { role: "assistant", content: answer.answer, answer, status: "complete", queuedContent: "" }];
  }

  next[index] = {
    role: "assistant",
    content: answer.answer,
    answer,
    status: "complete",
    queuedContent: "",
  };

  return next;
}

function findLastAssistantIndex(messages: ChatMessage[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === "assistant") {
      return index;
    }
  }

  return -1;
}

export interface CitationListItem {
  key: string;
  documentId: string;
  filename: string;
  page: number;
  physicalPage: number;
  quote: string;
  citation: Citation;
}

export function createCitationListItems(citations: Citation[]): CitationListItem[] {
  return citations.map((citation, index) => ({
    key: `${citation.documentId}:${citation.page}:${index}`,
    documentId: citation.documentId,
    filename: citation.filename,
    page: citation.page,
    physicalPage: citation.physicalPage,
    quote: citation.quote,
    citation,
  }));
}

export function scrollConversationToBottom(container: Pick<HTMLDivElement, "scrollHeight" | "scrollTop"> | null): void {
  if (!container) {
    return;
  }

  container.scrollTop = container.scrollHeight;
}
