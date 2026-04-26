import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Button({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "control-focus inline-flex min-h-11 items-center justify-center bg-[var(--color-ink)] px-4 py-2 text-[15px] font-semibold text-[var(--color-panel)] shadow-[4px_4px_0_var(--color-accent)] transition duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-x-0 disabled:hover:translate-y-0",
        className,
      )}
      {...props}
    />
  );
}
