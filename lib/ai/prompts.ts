import type { EvidenceCandidate } from "@/lib/retrieval/types";

export function buildRerankPrompt(question: string, candidates: EvidenceCandidate[]): string {
  return `你是文档问答系统的证据重排器。请判断每个候选片段是否能回答用户问题，并返回严格 JSON。

判定规则：
- canAnswer=true 只有在候选内容必须能直接回答用户问题时才允许。
- 候选内容必须匹配用户问题中的核心实体、指标、年份或条件；缺少关键条件时设为 canAnswer=false。
- 如果候选只能提供背景、目录、泛泛描述、相邻主题或需要其他证据才能回答，设为 canAnswer=false。
- relevance 表示候选对问题的直接回答程度，不是主题相似度。

用户问题：
${question}

候选证据：
${candidates
  .map(
    (candidate) => `ID: ${candidate.id}
文档: ${candidate.filename ?? candidate.documentId}
页码: ${formatEvidencePages(candidate)}
内容: ${candidate.content}`,
  )
  .join("\n\n")}

返回严格 JSON 对象，格式为：
{"scores":[{"id":"chunk id","relevance":0.0到1.0之间的数字,"canAnswer":true或false}]}`;
}

export function buildAnswerPrompt(question: string, evidence: EvidenceCandidate[]): string {
  const tableInstruction = isTableRequest(question)
    ? `
用户明确要求表格。请把能从证据中查到的数据整理成 Markdown 表格进行回答：
| 项目 | 数值 | 说明 |
| --- | --- | --- |
表格列名应贴合用户问题；不要输出 HTML 表格。`
    : "";

  return `你是一个严谨的中文文档问答机器人。只能使用下方证据回答用户问题，不得使用模型先验知识。

如果证据不足以回答问题，请回答“未在文档中找到答案”，不要编造。
如果可以回答，必须先基于证据正文组织答案，直接回答用户问了什么；不要只回答“在第几页”或“请查看第几页”。
页码只能作为出处，放在相关结论后面，例如“……（第 41 页）”。
如果涉及多个要点，请综合归纳为简短中文段落或列表，不要复述无关内容。
${tableInstruction}

用户问题：
${question}

证据：
${evidence
  .map(
    (item) => `证据ID: ${item.id}
文档: ${item.filename ?? item.documentId}
页码: ${formatEvidencePages(item)}
引用: ${item.quote}
正文: ${item.content}`,
  )
  .join("\n\n")}

返回严格 JSON：
{"answer":"回答文本","citationIds":["使用到的证据ID"]}`;
}

function isTableRequest(question: string): boolean {
  return /表格|表|列表|对比表|整理成表|table/i.test(question);
}

function formatEvidencePages(candidate: EvidenceCandidate): string {
  if (candidate.displayPageStart === candidate.displayPageEnd) {
    return String(candidate.displayPageStart);
  }

  return `${candidate.displayPageStart}-${candidate.displayPageEnd}`;
}
