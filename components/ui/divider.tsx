import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type DividerProps = {
  className?: string;
  type?: "no-text" | "with-text";
  text?: string;
  /** Custom centre content (e.g. a button). Overrides `text` when provided. */
  children?: ReactNode;
};

export function Divider({ className, type = "with-text", text = "Try an example", children }: DividerProps) {
  const isNoText = type === "no-text";
  const isWithText = type === "with-text";

  return (
    <div className={cn(
      "flex items-center justify-center relative w-full",
      isNoText ? "" : "gap-4",
      className
    )}>
      <div className="flex-1 h-px bg-border min-w-0" />
      {isWithText && (
        <>
          {children ? (
            <div className="shrink-0">{children}</div>
          ) : (
            <div className="flex flex-col justify-center overflow-hidden relative shrink-0 text-muted-foreground text-sm text-center text-ellipsis whitespace-nowrap">
              <p className="leading-5 truncate">{text}</p>
            </div>
          )}
          <div className="flex-1 h-px bg-border min-w-0" />
        </>
      )}
    </div>
  );
}
