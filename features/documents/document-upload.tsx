"use client";

import { useUploadDocumentMutation } from "@/queries/documents";
import { Card } from "@/components/ui/card";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { useAppStore } from "@/stores/app-store";

export function DocumentUpload() {
  const upload = useUploadDocumentMutation();
  const setActiveDocumentId = useAppStore((state) => state.setActiveDocumentId);

  return (
    <Card className="p-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[18px] leading-none tracking-[-0.03em]">上传 PDF</h2>
          {upload.isPending ? <LoadingIndicator className="text-[12px]" label="上传中" /> : null}
        </div>
        <label className="control-focus block cursor-pointer border border-dashed border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-center text-[13px] leading-[1.4] text-[var(--color-muted)] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[var(--color-panel-muted)]">
          <span className="font-semibold text-[var(--color-ink)]">
            {upload.isPending ? "正在上传文档" : "选择文件"}
          </span>
          <input
            type="file"
            accept="application/pdf"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                upload.mutate(file, {
                  onSuccess(document) {
                    setActiveDocumentId(document.id);
                  },
                });
              }
            }}
          />
        </label>
        {upload.data ? (
          <p className="line-clamp-1 text-[12px] text-[var(--color-muted)]">已上传，正在后台解析：{upload.data.filename}</p>
        ) : null}
        {upload.error ? <p className="line-clamp-1 text-[12px] text-[var(--color-error)]">{upload.error.message}</p> : null}
      </div>
    </Card>
  );
}
