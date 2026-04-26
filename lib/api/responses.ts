import { NextResponse } from "next/server";
import type { FieldError } from "@/lib/types";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: FieldError[];
  };
}

export function ok<T>(data: T): NextResponse<{ data: T }> {
  return NextResponse.json({ data }, { status: 200 });
}

export function created<T>(data: T, location: string): NextResponse<{ data: T }> {
  return NextResponse.json(
    { data },
    {
      status: 201,
      headers: { Location: location },
    },
  );
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: FieldError[],
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details && details.length > 0 ? { details } : {}),
      },
    },
    { status },
  );
}

export function handleRouteError(error: unknown): NextResponse<ApiErrorBody> {
  if (isPostgresMissingRelationError(error)) {
    return apiError(
      503,
      "database_not_initialized",
      "Database schema is not initialized. Run db/migrations/0001_initial.sql in PostgreSQL.",
    );
  }

  return apiError(500, "internal_error", "Internal server error");
}

function isPostgresMissingRelationError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "42P01"
  );
}
