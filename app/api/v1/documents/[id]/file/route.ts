import { NextRequest, NextResponse } from "next/server";
import { apiError, handleRouteError } from "@/lib/api/responses";
import { createAppDatabase } from "@/lib/db/app-database";
import { createAppPdfStorage } from "@/lib/storage/app-storage";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const page = _request.nextUrl.searchParams.get("page");
    const db = createAppDatabase();
    const document = await db.getDocument(id);

    if (!document) {
      return apiError(404, "not_found", "Document not found");
    }

    const storage = createAppPdfStorage();
    const signedUrl = await storage.createSignedUrl(document.storagePath, 60 * 10);

    return NextResponse.redirect(createDocumentFileRedirectUrl(_request, signedUrl, page));
  } catch (error) {
    return handleRouteError(error);
  }
}

export function createDocumentFileRedirectUrl(request: Pick<NextRequest, "headers" | "url">, fileUrl: string, page: string | null): string {
  const absoluteUrl = new URL(fileUrl, getRequestOrigin(request)).toString();
  return appendPdfPageFragment(absoluteUrl, page);
}

export function getRequestOrigin(request: Pick<NextRequest, "headers" | "url">): string {
  const internalUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host") ?? internalUrl.host;
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const protocol = forwardedProto ?? internalUrl.protocol.replace(/:$/, "");

  return `${protocol}://${host}`;
}

export function appendPdfPageFragment(url: string, page: string | null): string {
  const pageNumber = Number(page);

  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    return url;
  }

  return `${url}#page=${pageNumber}`;
}
