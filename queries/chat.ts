"use client";

import { useMutation } from "@tanstack/react-query";
import type { ChatAnswer } from "@/lib/types";
import { ApiClientError, parseApiResponse } from "@/queries/api-client";

export type ChatStreamMessage =
  | { type: "start" }
  | { type: "delta"; text: string }
  | { type: "complete"; answer: ChatAnswer }
  | { type: "error"; message: string };

export function useAskQuestionMutation() {
  return useMutation({
    mutationFn: (input: { question: string; documentIds: string[] }) => askQuestion(input),
  });
}

export async function askQuestion(input: { question: string; documentIds: string[] }): Promise<ChatAnswer> {
  let finalAnswer: ChatAnswer | null = null;

  await streamQuestion(input, {
    onMessage(message) {
      if (message.type === "complete") {
        finalAnswer = message.answer;
      }
    },
  });

  if (!finalAnswer) {
    throw new Error("Chat stream ended before completion");
  }

  return finalAnswer;
}

export async function streamQuestion(
  input: { question: string; documentIds: string[] },
  handlers: { onMessage(message: ChatStreamMessage): void },
): Promise<void> {
  const response = await fetch("/api/v1/chat", {
    method: "POST",
    headers: {
      Accept: "text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok || !response.body) {
    await parseApiResponse(response);
    throw new ApiClientError(response.status, "stream_unavailable", "Chat stream unavailable");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }

    const drained = drainSseMessages(buffer + decoder.decode(value, { stream: true }));
    buffer = drained.rest;

    for (const message of drained.messages) {
      handlers.onMessage(message);
    }
  }

  const drained = drainSseMessages(buffer + decoder.decode());
  for (const message of drained.messages) {
    handlers.onMessage(message);
  }
}

export function parseSseMessages(chunks: string[]): ChatStreamMessage[] {
  let buffer = "";
  const messages: ChatStreamMessage[] = [];

  for (const chunk of chunks) {
    const drained = drainSseMessages(buffer + chunk);
    buffer = drained.rest;
    messages.push(...drained.messages);
  }

  return messages;
}

function drainSseMessages(buffer: string): { messages: ChatStreamMessage[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const messages: ChatStreamMessage[] = [];

  for (const part of parts) {
    const dataLine = part.split("\n").find((line) => line.startsWith("data: "));
    if (!dataLine) {
      continue;
    }

    messages.push(JSON.parse(dataLine.slice("data: ".length)) as ChatStreamMessage);
  }

  return { messages, rest };
}
