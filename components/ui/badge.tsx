import type { ButtonHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type BadgeProps =
  | (HTMLAttributes<HTMLSpanElement> & { asButton?: false })
  | (ButtonHTMLAttributes<HTMLButtonElement> & { asButton: true });

export function Badge({ asButton, className, ...props }: BadgeProps) {
  const classes = cn(
    "inline-flex border border-[var(--color-line)] bg-[var(--color-paper)] px-2.5 py-1 text-xs font-semibold tracking-[0.12px] text-[var(--color-muted)]",
    asButton ? "control-focus cursor-pointer transition hover:border-[var(--color-line-strong)] hover:text-[var(--color-ink)]" : "",
    className,
  );

  if (asButton) {
    return <button type="button" className={classes} {...(props as ButtonHTMLAttributes<HTMLButtonElement>)} />;
  }

  return <span className={classes} {...(props as HTMLAttributes<HTMLSpanElement>)} />;
}
