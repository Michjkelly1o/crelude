import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

// Figma: Featured icon set — node 1626-8412 (sizes xs → xl; lg / lg-off for step states)

export type FeaturedIconType = "xs" | "sm" | "md" | "lg" | "lg-off" | "xl";

export type FeaturedIconProps = {
  icon: LucideIcon;
  type?: FeaturedIconType;
  className?: string;
  /** Extra classes for the inner card (e.g. `rounded-full` to match the outer when the outer is round). */
  innerClassName?: string;
  iconClassName?: string;
};

const FEATURED_ICON_RADIAL =
  "bg-[radial-gradient(120%_120%_at_50%_0%,var(--muted)_0%,var(--border)_100%)] dark:bg-[radial-gradient(120%_120%_at_50%_0%,var(--stone-700)_0%,var(--stone-800)_100%)]";

export function FeaturedIcon({
  icon: Icon,
  type = "sm",
  className,
  innerClassName,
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
        "size-[62px] rounded-2xl bg-secondary p-3",
        isLg && "size-[62px] rounded-2xl p-3",
        isXl && "size-[82px] rounded-[20px] p-4",
        isMd && "size-12 rounded-xl p-1.5",
        isXs && "size-8 rounded-lg p-1",
        isSm && "size-10 rounded-xl p-1.5",
        !isLgOff && FEATURED_ICON_RADIAL,
        className
      )}
    >
      <div
        className={cn(
          "flex h-full w-full flex-1 items-center justify-center border border-border bg-card drop-shadow-[0px_1px_5px_rgba(0,0,0,0.05)]",
          isLgOrLgOff && "rounded-xl p-2",
          isXl && "rounded-xl p-3",
          isMd && "rounded-lg p-2",
          isSm && "rounded-lg p-1.5",
          isXs && "rounded-md p-1",
          innerClassName
        )}
      >
        <Icon
          className={cn(
            isXs && "size-3.5",
            isSm && "size-4",
            isMd && "size-4",
            isLgOrLgOff && "size-[18px]",
            isXl && "size-6",
            isLgOff ? "text-muted-foreground" : "text-foreground",
            iconClassName
          )}
          strokeWidth={2}
        />
      </div>
    </div>
  );
}
