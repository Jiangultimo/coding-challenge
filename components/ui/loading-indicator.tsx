import { cn } from "@/lib/utils";

interface LoadingIndicatorProps {
  label: string;
  className?: string;
}

export function LoadingIndicator({ label, className }: LoadingIndicatorProps) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[var(--color-muted)]", className)}>
      <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-accent)]" />
      <span>{label}</span>
    </span>
  );
}
