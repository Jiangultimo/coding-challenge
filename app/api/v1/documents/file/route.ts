import { NextRequest, NextResponse } from "next/server";
import { apiError, handleRouteError } from "@/lib/api/responses";
import { createAppPdfStorage } from "@/lib/storage/app-storage";

export async function GET(request: NextRequest) {
  try {
    const path = request.nextUrl.searchParams.get("path");

    if (!path) {
      return apiError(422, "validation_error", "Request validation failed", [
        { field: "path", message: "PDF path is required", code: "required" },
      ]);
    }

    const bytes = await createAppPdfStorage().downloadPdf(path);
    const body = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(body).set(bytes);

    return new NextResponse(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(bytes.byteLength),
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
