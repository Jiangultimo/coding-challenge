import type { Citation } from "@/lib/types";
import { MarkdownContent } from "@/components/ai-elements/markdown-content";
import { createCitationListItems } from "@/features/chat/chat-panel";

export function Response({
  answer,
  citations,
  onCitationClick,
}: {
  answer: string;
  citations: Citation[];
  onCitationClick?: (citation: Citation) => void;
}) {
  return (
    <div className="space-y-3">
      <MarkdownContent content={answer} />
      {citations.length > 0 ? (
        <div className="border-t border-[var(--color-line)] pt-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--color-muted)]">
            {createCitationListItems(citations).map((item, index) => (
              <span key={item.key} className="inline-flex items-center">
                <button
                  type="button"
                  className="control-focus inline-flex max-w-[260px] items-center gap-1 border border-[var(--color-line)] bg-[var(--color-panel)] px-2 py-1 text-left transition hover:border-[var(--color-line-strong)] hover:bg-[var(--color-panel-muted)] disabled:cursor-default"
                  disabled={!onCitationClick}
                  onClick={() => onCitationClick?.(item.citation)}
                  title={`${index + 1}. ${formatCitationLabel(item.filename, item.page)}`}
                >
                  <span className="shrink-0 text-[var(--color-accent)]">{index + 1}</span>
                  <span className="min-w-0 truncate">{formatSourceFilename(item.filename)}</span>
                  <span className="shrink-0 text-[var(--color-accent)]">p.{item.page}</span>
                </button>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatCitationLabel(filename: string, page: number): string {
  return `${formatSourceFilename(filename)} p.${page}`;
}

function formatSourceFilename(filename: string): string {
  return filename.replace(/[-_]+/g, " ");
}
