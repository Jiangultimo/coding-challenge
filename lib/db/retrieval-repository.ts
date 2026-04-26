import type { Queryable } from "@/lib/db/postgres";
import type { EvidenceCandidate } from "@/lib/retrieval/types";

interface ChunkSearchRow {
  id: string;
  document_id: string;
  filename: string;
  page_start: number;
  page_end: number;
  display_page_start?: number | null;
  display_page_end?: number | null;
  content: string;
  quote: string;
  score: number;
}

function mapCandidate(row: ChunkSearchRow): EvidenceCandidate {
  return {
    id: row.id,
    documentId: row.document_id,
    filename: row.filename,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    displayPageStart: row.display_page_start ?? row.page_start,
    displayPageEnd: row.display_page_end ?? row.page_end,
    content: row.content,
    quote: row.quote,
    score: row.score,
  };
}

export async function keywordSearchChunks(
  db: Queryable,
  question: string,
  documentIds: string[],
  limit: number,
): Promise<EvidenceCandidate[]> {
  const rows = await db.query<ChunkSearchRow>(
    `select k.id, k.document_id, d.filename, k.page_start, k.page_end, k.display_page_start, k.display_page_end, k.content, k.quote, k.rank as score
     from keyword_document_chunks($1, $2, $3::uuid[]) k
     join documents d on d.id = k.document_id`,
    [question, limit, documentIds.length > 0 ? documentIds : null],
  );

  return rows.map(mapCandidate);
}
