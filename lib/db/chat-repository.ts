import type { Citation } from "@/lib/types";
import type { Queryable } from "@/lib/db/postgres";

export async function createChatSession(db: Queryable, title = "New chat"): Promise<string> {
  const rows = await db.query<{ id: string }>(
    "insert into chat_sessions (title) values ($1) returning id",
    [title],
  );

  return rows[0].id;
}

export async function saveChatMessage(
  db: Queryable,
  input: {
    sessionId: string | null;
    role: "user" | "assistant";
    content: string;
    citations?: Citation[];
  },
): Promise<void> {
  await db.query(
    `insert into chat_messages (session_id, role, content, citations)
     values ($1, $2, $3, $4::jsonb)`,
    [input.sessionId, input.role, input.content, JSON.stringify(input.citations ?? [])],
  );
}
