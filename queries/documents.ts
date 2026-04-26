"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DocumentSummary } from "@/lib/types";
import { apiGet, parseApiResponse } from "@/queries/api-client";

const DOCUMENTS_REFETCH_INTERVAL_MS = 2500;

export function useDocumentsQuery() {
  return useQuery({
    queryKey: ["documents"],
    queryFn: () => apiGet<DocumentSummary[]>("/api/v1/documents"),
    refetchInterval: (query) => getDocumentsRefetchInterval(query.state.data),
  });
}

export function getDocumentsRefetchInterval(documents: DocumentSummary[] | undefined): number | false {
  return hasUnfinishedDocuments(documents) ? DOCUMENTS_REFETCH_INTERVAL_MS : false;
}

export function hasUnfinishedDocuments(documents: DocumentSummary[] | undefined): boolean {
  return documents?.some((document) => document.status === "processing" || document.status === "uploaded") ?? false;
}

export function useUploadDocumentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return parseApiResponse<DocumentSummary>(
        await fetch("/api/v1/documents", {
          method: "POST",
          body: formData,
        }),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });
}
