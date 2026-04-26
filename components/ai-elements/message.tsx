import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface MessageProps extends HTMLAttributes<HTMLDivElement> {
  role?: "user" | "assistant";
  from?: "user" | "assistant";
}

export function Message({ role, from, className, ...props }: MessageProps) {
  const messageRole = role ?? from ?? "assistant";

  return (
    <div
      className={cn(
        "max-w-[86%] border px-4 py-3 text-[15px] leading-[1.6]",
        messageRole === "user"
          ? "ml-auto border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-panel)]"
          : "mr-auto border-[var(--color-line)] bg-[var(--color-paper)] text-[var(--color-ink)]",
        className,
      )}
      {...props}
    />
  );
}

export function MessageContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("space-y-3", className)} {...props} />;
}
