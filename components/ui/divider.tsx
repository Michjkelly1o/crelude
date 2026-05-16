import { cn } from "@/lib/utils";

type DividerProps = {
  className?: string;
  type?: "no-text" | "with-text";
  text?: string;
};

export function Divider({ className, type = "with-text", text = "Try an example" }: DividerProps) {
  const isNoText = type === "no-text";
  const isWithText = type === "with-text";

  return (
    <div className={cn(
      "flex items-center justify-center relative w-full",
      isNoText ? "" : "gap-4",
      className
    )}>
      <div className="flex-1 h-[1px] bg-stone-200 min-w-0" />
      {isWithText && (
        <>
          <div className="flex flex-col justify-center overflow-hidden relative shrink-0 text-gray-400 text-sm text-center text-ellipsis whitespace-nowrap">
            <p className="leading-5 truncate">{text}</p>
          </div>
          <div className="flex-1 h-[1px] bg-stone-200 min-w-0" />
        </>
      )}
    </div>
  );
}
