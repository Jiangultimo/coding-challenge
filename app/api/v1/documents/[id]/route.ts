import { NextRequest } from "next/server";
import { apiError, handleRouteError, ok } from "@/lib/api/responses";
import { createAppDatabase } from "@/lib/db/app-database";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const document = await createAppDatabase().getDocument(id);

    if (!document) {
      return apiError(404, "not_found", "Document not found");
    }

    return ok(document);
  } catch (error) {
    return handleRouteError(error);
  }
}
