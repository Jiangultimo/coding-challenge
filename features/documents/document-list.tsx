"use client";

import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { useDocumentsQuery } from "@/queries/documents";
import { useAppStore } from "@/stores/app-store";
import type { DocumentSummary } from "@/lib/types";

interface DocumentListLoadingState {
  isLoading: boolean;
  document: DocumentSummary | undefined;
}

export function DocumentList() {
  const documents = useDocumentsQuery();
  const activeDocumentId = useAppStore((state) => state.activeDocumentId);
  const setActiveDocumentId = useAppStore((state) => state.setActiveDocumentId);
  const activeDocument = documents.data?.find((document) => document.id === activeDocumentId) ?? documents.data?.[0];

  useEffect(() => {
    if (!activeDocumentId && documents.data?.[0]) {
      setActiveDocumentId(documents.data[0].id);
    }
  }, [activeDocumentId, documents.data, setActiveDocumentId]);

  return (
    <Card className="min-w-0 flex-1 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-muted)]">当前文档</p>
          <h2 className="mt-1 line-clamp-1 font-display text-[18px] leading-none tracking-[-0.03em]">
            {documents.isLoading && !activeDocument ? "正在加载文档" : activeDocument?.filename ?? "尚未上传 PDF"}
          </h2>
          <p className="mt-1 line-clamp-1 text-[12px] leading-[1.35] text-[var(--color-muted)]">
            {isDocumentListLoading({ isLoading: documents.isLoading, document: activeDocument }) ? (
              <LoadingIndicator
                className="text-[12px]"
                label={documentListStateText({
                  isLoading: documents.isLoading,
                  document: activeDocument,
                })}
              />
            ) : (
              documentStatusText(activeDocument)
            )}
          </p>
        </div>
        {activeDocument ? <Badge>{activeDocument.status}</Badge> : null}
      </div>
    </Card>
  );
}

export function isDocumentListLoading(state: DocumentListLoadingState): boolean {
  return state.isLoading || state.document?.status === "uploaded" || state.document?.status === "processing";
}

export function documentListStateText(state: DocumentListLoadingState): string {
  if (state.document?.status === "uploaded" || state.document?.status === "processing") {
    return "正在解析文档...";
  }

  return "正在加载文档...";
}

function documentStatusText(document: DocumentSummary | undefined) {
  if (!document) {
    return "上传后会自动进入后台解析，完成后即可提问。";
  }

  if (document.status === "ready") {
    return `${document.pageCount ?? 0} 页已就绪，可用于问答和右侧预览。`;
  }

  if (document.status === "failed") {
    return document.errorMessage ? `解析失败：${document.errorMessage}` : "解析失败，请重试。";
  }

  return "正在解析文档...";
}
