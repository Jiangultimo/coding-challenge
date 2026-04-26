"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PromptInputProps {
  value: string;
  disabled?: boolean;
  onChange(value: string): void;
  onSubmit(): void;
}

export function PromptInput({ value, disabled, onChange, onSubmit }: PromptInputProps) {
  const canSubmit = !disabled && value.trim().length > 0;

  return (
    <form
      className="flex flex-col gap-3 border border-[var(--color-line)] bg-[var(--color-paper)] p-3 sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <textarea
        className="control-focus min-h-16 flex-1 resize-none border border-[var(--color-line)] bg-[var(--color-panel)] px-4 py-3 text-[15px] leading-[1.6] text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-soft)] focus:border-[var(--color-focus)]"
        placeholder="问一个只基于文档的问题..."
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            !shouldSubmitPromptFromKey({
              key: event.key,
              shiftKey: event.shiftKey,
              isComposing: event.nativeEvent.isComposing,
            })
          ) {
            return;
          }

          event.preventDefault();
          if (canSubmit) {
            onSubmit();
          }
        }}
        disabled={disabled}
      />
      <Button type="submit" disabled={!canSubmit}>
        发送
      </Button>
    </form>
  );
}

interface PromptKeyEvent {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
}

export function shouldSubmitPromptFromKey(event: PromptKeyEvent): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing;
}

export function PromptInputTextarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "control-focus min-h-16 flex-1 resize-none border border-[var(--color-line)] bg-[var(--color-panel)] px-4 py-3 text-[15px] leading-[1.6] text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-soft)] focus:border-[var(--color-focus)]",
        className,
      )}
      {...props}
    />
  );
}

export function PromptInputButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <Button {...props} />;
}
