"use client";

import { useState } from "react";
import { ChatPanel } from "@/features/chat/chat-panel";
import { DocumentList } from "@/features/documents/document-list";
import { DocumentUpload } from "@/features/documents/document-upload";
import { PdfPreview } from "@/features/documents/pdf-preview";
import { useDocumentsQuery } from "@/queries/documents";
import { useAppStore } from "@/stores/app-store";
import type { Citation } from "@/lib/types";

interface PreviewState {
  documentId: string | null;
  page: number;
}

export function DocumentWorkbench() {
  const [previewState, setPreviewState] = useState<PreviewState>({ documentId: null, page: 1 });
  const documents = useDocumentsQuery();
  const activeDocumentId = useAppStore((state) => state.activeDocumentId);
  const setActiveDocumentId = useAppStore((state) => state.setActiveDocumentId);
  const activeDocument = documents.data?.find((document) => document.id === activeDocumentId) ?? documents.data?.[0];
  const previewPage = resolvePreviewPage(activeDocument?.id ?? null, previewState);

  return (
    <div className="mx-auto flex h-screen min-h-0 w-full max-w-[1440px] flex-col gap-3 overflow-hidden px-3 py-3 sm:px-5">
      <header className="workbench-reveal shrink-0 border border-[var(--color-line-strong)] bg-[var(--color-panel)] px-3 py-3 shadow-[4px_4px_0_var(--color-ink)] sm:px-4">
        <div className="grid items-center gap-3 lg:grid-cols-[minmax(220px,0.7fr)_minmax(0,1.3fr)]">
          <div>
            <h1 className="font-display text-[24px] leading-none tracking-[-0.03em] sm:text-[30px]">文档问答</h1>
            <p className="mt-1 max-w-xl text-[13px] leading-[1.45] text-[var(--color-muted)]">
            上传 PDF 后后台解析，左侧提问，右侧实时预览引用页。
            </p>
          </div>
          <div className="grid min-w-0 gap-3 md:grid-cols-[260px_minmax(0,1fr)]">
            <DocumentUpload />
            <DocumentList />
          </div>
        </div>
      </header>

      <section className="workbench-reveal grid min-h-0 flex-1 gap-3 overflow-hidden xl:grid-cols-[minmax(0,0.92fr)_minmax(420px,1.08fr)]">
        <ChatPanel
          onCitationClick={(citation) => {
            setActiveDocumentId(citation.documentId);
            setPreviewState({ documentId: citation.documentId, page: resolveCitationPreviewPage(citation) });
          }}
        />
        <PdfPreview
          document={activeDocument}
          page={previewPage}
          onPageChange={(page) => {
            setPreviewState({ documentId: activeDocument?.id ?? null, page });
          }}
        />
      </section>
    </div>
  );
}

export function resolvePreviewPage(activeDocumentId: string | null, previewState: PreviewState): number {
  return activeDocumentId === previewState.documentId ? previewState.page : 1;
}

export function resolveCitationPreviewPage(citation: Citation): number {
  return citation.physicalPage || citation.page;
}
