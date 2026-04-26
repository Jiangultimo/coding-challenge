import { forwardRef } from "react";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const Conversation = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function Conversation(
  { className, ...props },
  ref,
) {
  return <div ref={ref} className={cn("flex min-h-0 flex-col gap-4", className)} {...props} />;
});

export function ConversationContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-1 flex-col gap-4 overflow-y-auto", className)} {...props} />;
}
