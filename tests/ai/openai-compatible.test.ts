import { afterEach, describe, expect, it, vi } from "vitest";

const mockEmbeddingsCreate = vi.fn();
const mockChatCompletionsCreate = vi.fn();
const mockOpenAI = vi.fn();

vi.mock("openai", () => ({
  default: mockOpenAI,
}));

mockOpenAI.mockImplementation(function OpenAIMock(this: unknown, options) {
  return {
  options,
  embeddings: {
    create: mockEmbeddingsCreate,
  },
  chat: {
    completions: {
      create: mockChatCompletionsCreate,
    },
  },
  };
});

const validEnv = {
  POSTGRES_HOST: "192.168.3.209",
  POSTGRES_PORT: "5432",
  POSTGRES_USER: "jiangultimo",
  POSTGRES_PASSWORD: "Jiang1955.com",
  POSTGRES_DATABASE: "codechallenge",
  PDF_STORAGE_DIR: "storage/pdfs",
  LLM_API_KEY: "llm-key",
  LLM_BASE_URL: "https://llm.example/v1",
  LLM_CHAT_MODEL: "chat-model",
  LLM_EMBEDDING_MODEL: "embedding-model",
  EMBEDDING_DIMENSIONS: "3072",
  JINA_API_KEY: "jina-key",
  JINA_RERANK_MODEL: "jina-reranker-v3",
  QDRANT_URL: "https://qdrant.example",
  QDRANT_API_KEY: "qdrant-key",
  QDRANT_COLLECTION_NAME: "document-analyzer",
};

function stubValidEnv() {
  vi.stubEnv("POSTGRES_HOST", validEnv.POSTGRES_HOST);
  vi.stubEnv("POSTGRES_PORT", validEnv.POSTGRES_PORT);
  vi.stubEnv("POSTGRES_USER", validEnv.POSTGRES_USER);
  vi.stubEnv("POSTGRES_PASSWORD", validEnv.POSTGRES_PASSWORD);
  vi.stubEnv("POSTGRES_DATABASE", validEnv.POSTGRES_DATABASE);
  vi.stubEnv("PDF_STORAGE_DIR", validEnv.PDF_STORAGE_DIR);
  vi.stubEnv("LLM_API_KEY", validEnv.LLM_API_KEY);
  vi.stubEnv("LLM_BASE_URL", validEnv.LLM_BASE_URL);
  vi.stubEnv("LLM_CHAT_MODEL", validEnv.LLM_CHAT_MODEL);
  vi.stubEnv("LLM_EMBEDDING_MODEL", validEnv.LLM_EMBEDDING_MODEL);
  vi.stubEnv("EMBEDDING_DIMENSIONS", validEnv.EMBEDDING_DIMENSIONS);
  vi.stubEnv("JINA_API_KEY", validEnv.JINA_API_KEY);
  vi.stubEnv("JINA_RERANK_MODEL", validEnv.JINA_RERANK_MODEL);
  vi.stubEnv("QDRANT_URL", validEnv.QDRANT_URL);
  vi.stubEnv("QDRANT_API_KEY", validEnv.QDRANT_API_KEY);
  vi.stubEnv("QDRANT_COLLECTION_NAME", validEnv.QDRANT_COLLECTION_NAME);
}

describe("OpenAI-compatible LLM adapter", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockEmbeddingsCreate.mockReset();
    mockChatCompletionsCreate.mockReset();
    mockOpenAI.mockClear();
  });

  it("creates embeddings with configured base URL, API key, model, and dimensions", async () => {
    stubValidEnv();
    mockEmbeddingsCreate.mockResolvedValue({
      data: [{ embedding: [0.1, 0.2] }, { embedding: [0.3, 0.4] }],
    });
    const { embedTexts } = await import("@/lib/ai/openai-compatible");

    const embeddings = await embedTexts(["第一页", "第二页"]);

    expect(mockOpenAI).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: "llm-key",
        baseURL: "https://llm.example/v1",
      }),
    );
    expect(mockEmbeddingsCreate).toHaveBeenCalledWith({
      model: "embedding-model",
      input: ["第一页", "第二页"],
      dimensions: 3072,
    });
    expect(embeddings).toEqual([[0.1, 0.2], [0.3, 0.4]]);
  });

  it("creates the OpenAI client with proxy-aware fetch", async () => {
    stubValidEnv();
    mockEmbeddingsCreate.mockResolvedValue({
      data: [{ embedding: [0.1, 0.2] }],
    });
    const { embedTexts } = await import("@/lib/ai/openai-compatible");

    await embedTexts(["第一页"]);

    expect(mockOpenAI).toHaveBeenCalledWith(
      expect.objectContaining({
        fetch: expect.any(Function),
      }),
    );
  });

  it("batches embeddings to avoid one large timeout-prone request", async () => {
    stubValidEnv();
    vi.stubEnv("LLM_EMBEDDING_BATCH_SIZE", "2");
    mockEmbeddingsCreate
      .mockResolvedValueOnce({
        data: [{ embedding: [0.1] }, { embedding: [0.2] }],
      })
      .mockResolvedValueOnce({
        data: [{ embedding: [0.3] }],
      });
    const { embedTexts } = await import("@/lib/ai/openai-compatible");

    const embeddings = await embedTexts(["a", "b", "c"]);

    expect(mockEmbeddingsCreate).toHaveBeenCalledTimes(2);
    expect(mockEmbeddingsCreate).toHaveBeenNthCalledWith(1, {
      model: "embedding-model",
      input: ["a", "b"],
      dimensions: 3072,
    });
    expect(mockEmbeddingsCreate).toHaveBeenNthCalledWith(2, {
      model: "embedding-model",
      input: ["c"],
      dimensions: 3072,
    });
    expect(embeddings).toEqual([[0.1], [0.2], [0.3]]);
  });

  it("uses the configured chat model for grounded answers", async () => {
    stubValidEnv();
    mockChatCompletionsCreate.mockResolvedValue({
      choices: [{ message: { content: "{\"answer\":\"答案\",\"citationIds\":[\"chunk_1\"]}" } }],
    });
    const { answerWithLlm } = await import("@/lib/ai/openai-compatible");

    const answer = await answerWithLlm("收入是多少？", [
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "收入为100元",
        quote: "收入为100元",
        score: 0.9,
      },
    ]);

    expect(mockChatCompletionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "chat-model",
        response_format: { type: "json_object" },
        temperature: 0.1,
      }),
    );
    expect(mockChatCompletionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [
          expect.objectContaining({
            content: expect.stringContaining("不要只回答“在第几页”"),
          }),
        ],
      }),
    );
    expect(answer).toEqual({ answer: "答案", citationIds: ["chunk_1"] });
  });

  it("streams grounded answer text with the configured chat model", async () => {
    stubValidEnv();
    async function* stream() {
      yield { choices: [{ delta: { content: "{\"answer\":\"答" } }] };
      yield { choices: [{ delta: { content: "案\",\"citationIds\":[\"chunk_1\"]}" } }] };
    }
    mockChatCompletionsCreate.mockResolvedValue(stream());
    const { streamAnswerWithLlm } = await import("@/lib/ai/openai-compatible");

    const chunks: string[] = [];
    for await (const chunk of streamAnswerWithLlm("收入是多少？", [
      {
        id: "chunk_1",
        documentId: "doc_1",
        filename: "report.pdf",
        pageStart: 1,
        pageEnd: 1,
        displayPageStart: 1,
        displayPageEnd: 1,
        content: "收入为100元",
        quote: "收入为100元",
        score: 0.9,
      },
    ])) {
      chunks.push(chunk);
    }

    expect(mockChatCompletionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "chat-model",
        response_format: { type: "json_object" },
        stream: true,
      }),
    );
    expect(chunks).toEqual(["{\"answer\":\"答", "案\",\"citationIds\":[\"chunk_1\"]}"]);
  });

});
