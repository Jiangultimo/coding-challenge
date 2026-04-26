# Document Analyzer Challenge

## 安装与启动

```bash
cp .env.example .env
# 填写 .env 中的 LLM_API_KEY 和 JINA_API_KEY
docker compose up --build
```

启动后访问 `http://localhost:3000`。

## 模型与 API Key

本项目使用 OpenAI-compatible Chat/Embedding 服务、Qdrant 向量数据库和 Jina AI Rerank API。

使用 Docker Compose 启动时，`.env` 中必须配置：

```bash
LLM_API_KEY=
JINA_API_KEY=
```

`LLM_API_KEY` 来自 OpenAI 或兼容模型服务平台；`JINA_API_KEY` 来自 Jina AI。

通常保留 `.env.example` 默认值即可：

```bash
LLM_BASE_URL=https://api.openai.com/v1
LLM_CHAT_MODEL=gpt-4o-mini
LLM_EMBEDDING_MODEL=text-embedding-3-large
EMBEDDING_DIMENSIONS=3072
JINA_RERANK_MODEL=jina-reranker-v3
```

使用其他 OpenAI-compatible 平台时，修改 `LLM_BASE_URL`、`LLM_CHAT_MODEL`、`LLM_EMBEDDING_MODEL` 和 `EMBEDDING_DIMENSIONS`。

Docker Compose 会启动本地 PostgreSQL 和 Qdrant，并给应用注入默认连接配置，因此下面这些变量不是必须填写：

```bash
POSTGRES_HOST=db
POSTGRES_PORT=5432
POSTGRES_USER=document_analyzer
POSTGRES_PASSWORD=document_analyzer
POSTGRES_DATABASE=document_analyzer
POSTGRES_DATA_DIR=storage/postgres
PDF_STORAGE_DIR=storage/pdfs
QDRANT_URL=http://qdrant:6333
QDRANT_API_KEY=local-qdrant-key
QDRANT_COLLECTION_NAME=document-analyzer
QDRANT_STORAGE_DIR=storage/qdrant
```

如需修改数据库账号、数据目录、PDF 存储目录、Qdrant API Key、collection 名称或向量数据目录，可在 `.env` 中覆盖对应变量。`QDRANT_URL` 在 Docker Compose 下会固定注入为 `http://qdrant:6333`，不需要手动配置。

## 上传 PDF 并开始对话

1. 打开 `http://localhost:3000`。
2. 在顶部“上传 PDF”区域上传 `docs/腾讯2025年度报告.pdf`。
3. 等待文档状态变为 `ready`。
4. 在聊天框提问，例如：
   - `腾讯2025年的总收入是多少？`
   - `公司的CEO是谁？`
   - `报告期末员工总数是多少？`
   - `简要介绍公司的AI战略。`
   - `2025年的净利润相比2024年增长了多少？`

回答会包含页码和简短引用；如果文档中没有答案，系统会说明未找到答案。

示例流程：

```text
+------------------------------------------------------------------------+
| 文档问答                                                                 |
| 上传 PDF 后后台解析，左侧提问，右侧实时预览引用页。                       |
|                                                                        |
| +------------------------+  +----------------------------------------+ |
| | 上传 PDF               |  | 当前文档                               | |
| | [选择文件]             |  | 腾讯2025年度报告.pdf                   | |
| | 腾讯2025年度报告.pdf   |  | status: ready                          | |
| +------------------------+  +----------------------------------------+ |
+------------------------------------------------------------------------+

+------------------------------------+  +----------------------------------+
| 提问                               |  | PDF 预览                         |
|                                    |  | 腾讯2025年度报告.pdf             |
| > 腾讯2025年的总收入是多少？       |  |                                  |
|                                    |  | [ - ] 100% [ + ] [上一页] 10 / n |
| < 答案...                          |  | [下一页]                         |
|   引用：第 10 页                   |  |                                  |
|                                    |  |              第 10 页            |
| [输入问题...]                      |  |          +-------------+         |
|                                    |  |          | PDF canvas  |         |
|                                    |  |          +-------------+         |
+------------------------------------+  +----------------------------------+
```

```text
上传腾讯年报
     |
     v
等待 status: ready
     |
     v
输入问题
     |
     v
获得带页码引用的回答
     |
     v
点击引用页码，在右侧 PDF 预览中定位出处
```

## 检索策略

PDF 通过 pdfjs-dist 读取文本层，并按坐标重建阅读顺序。系统会生成每页一个 page chunk，带前后页约 300 字符上下文；同时按空行合并生成目标大小约 800 字符的 semantic chunk。chunk 使用 `text-embedding-3-large` 生成 3072 维向量并写入 Qdrant。提问时先做 Qdrant 向量检索，并用 PostgreSQL 关键词检索补充召回。候选结果通过 RRF 合并后调用 `jina-reranker-v3` 重排，最终回答只使用重排后的证据并返回页码引用。

## 取舍说明

- 选择 Qdrant 是因为它在本项目需要的能力上比较均衡：支持稳定的 Docker 服务化部署、collection 管理、payload filter、按 `documentId` 过滤检索和删除重建向量。相比更偏本地原型的向量库，它更适合和 Web 应用、PostgreSQL 一起作为独立服务运行；相比更重的分布式向量数据库，它的接入和运维成本更低。
- 同时使用 PostgreSQL FTS 和向量检索，是因为财报里有大量数字、专有名词和中英文混合表达，纯向量检索容易漏掉精确匹配；成本是需要合并两路召回结果并做去重。
- 选择 rerank，是为了在混合召回后把最相关的证据排到前面，减少错误上下文进入回答。选择 Jina rerank，是因为它有现成 API、接入成本低，并且支持中英文文本；成本是增加了一次外部 API 调用和延迟。

## 后续计划

- 优化更细粒度的切片策略，减少按页切片带来的粗粒度召回问题。
- 在 PDF 预览中高亮引用对应文本，减少用户在页面内二次查找的成本。
- 加入受文档证据约束的对话上下文记忆，让追问能理解上一轮问题。
- 探索 Agentic RAG，用于问题拆解、查询改写和答案证据自校验。

## 真实对话截图

[真实对话截图](./screenshots/)

## 真实对话视频演示

[演示视频 - 点击下载](https://assets.sparkify.me/demo/%E5%BD%95%E5%B1%8F2026-04-27%2001.33.28.mov)