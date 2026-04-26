import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "border border-[var(--color-line)] bg-[var(--color-panel)] p-5 text-[var(--color-ink)] shadow-[4px_4px_0_color-mix(in_srgb,var(--color-ink)_14%,transparent)]",
        className,
      )}
      {...props}
    />
  );
}
