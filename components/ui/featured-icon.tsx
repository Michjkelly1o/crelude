import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

// Figma: Featured icon set — node 1626-8412 (sizes xs → xl; lg / lg-off for step states)

export type FeaturedIconType = "xs" | "sm" | "md" | "lg" | "lg-off" | "xl";

export type FeaturedIconProps = {
  icon: LucideIcon;
  type?: FeaturedIconType;
  className?: string;
  iconClassName?: string;
};

const STONE_RADIAL =
  "bg-[radial-gradient(120%_120%_at_50%_0%,#f4f4f1_0%,#e7e5e4_100%)]";

export function FeaturedIcon({
  icon: Icon,
  type = "sm",
  className,
  iconClassName,
}: FeaturedIconProps) {
  const isLg = type === "lg";
  const isLgOff = type === "lg-off";
  const isLgOrLgOff = isLg || isLgOff;
  const isMd = type === "md";
  const isXl = type === "xl";
  const isXs = type === "xs";
  const isSm = type === "sm";

  return (
    <div
      className={cn(
        // No overflow-hidden: it clips inner drop-shadow and can hide the tile edge next to the shell.
        "flex shrink-0 items-center justify-center",
        isLgOff &&
          "size-[62px] rounded-2xl bg-stone-50 p-3",
        isLg && "size-[62px] rounded-2xl p-3",
        isXl && "size-[82px] rounded-[20px] p-4",
        isMd && "size-12 rounded-xl p-1.5",
        isXs && "size-8 rounded-lg p-1",
        isSm && "size-10 rounded-xl p-1.5",
        !isLgOff && STONE_RADIAL,
        className
      )}
    >
      <div
        className={cn(
          "flex h-full w-full flex-1 items-center justify-center border border-stone-200 bg-white drop-shadow-[0px_1px_5px_rgba(0,0,0,0.05)]",
          isLgOrLgOff && "rounded-xl p-2",
          isXl && "rounded-xl p-3",
          isMd && "rounded-lg p-2",
          isSm && "rounded-lg p-1.5",
          isXs && "rounded-md p-1"
        )}
      >
        <Icon
          className={cn(
            isXs && "size-3.5",
            isSm && "size-4",
            isMd && "size-4",
            isLgOrLgOff && "size-[18px]",
            isXl && "size-6",
            isLgOff ? "text-gray-400" : "text-stone-800",
            iconClassName
          )}
          strokeWidth={2}
        />
      </div>
    </div>
  );
}
