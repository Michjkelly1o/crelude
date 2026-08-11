// Figma: Blueprint doc illustration — node 1779-4112
// Used by ExampleCard type="example-card" | "example-card-hover" as the featured icon.
// Replaces FeaturedIcon type="xl" for those two variants only.

import { cn } from "@/lib/utils"

// Each content line in the illustration: gradient pill, darker on the right,
// fading toward transparent on the left — reads as skeleton "text".
function DocLine({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "h-[6.5px] shrink-0 rounded-full",
        "bg-gradient-to-l from-[rgba(120,113,108,0.45)] to-[rgba(120,113,108,0)]",
        className
      )}
    />
  )
}

export type BlueprintDocIconProps = {
  className?: string
}

/**
 * BlueprintDocIcon — Figma node 1779-4112
 *
 * A mini "blueprint document" illustration used inside ExampleCard for the
 * `example-card` / `example-card-hover` variants (replaces FeaturedIcon `xl`).
 *
 * Two layers:
 *   1. Outer tile — a soft gray gradient frame, fills the 82px icon slot.
 *   2. White paper sheet — centered inside the tile with a drop shadow, so an
 *      even gray margin shows on all four sides.
 *
 * Theme-independent on purpose: the document always renders as light "paper",
 * which reads correctly on both light and dark ExampleCard surfaces.
 */
export function BlueprintDocIcon({ className }: BlueprintDocIconProps) {
  return (
    // Outer tile — gray gradient frame; centers the paper sheet.
    <div
      data-node-id="1779:4112"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-[18px] size-[82px]",
        "border border-white shadow-[0px_4.473px_13.418px_0px_rgba(0,0,0,0.1)]",
        className
      )}
      style={{
        background:
          "linear-gradient(143.3deg, var(--stone-100, #ebebe9) 30%, var(--stone-300, #d6d3d1) 100%)",
      }}
    >
      {/* White paper sheet — centered, even gray margin on all sides. */}
      <div
        data-node-id="1779:4114"
        className={cn(
          "flex w-[66px] flex-col items-start gap-[4.5px]",
          "rounded-[8px] bg-white p-[7px]",
          "shadow-[0px_3px_9px_0px_rgba(0,0,0,0.16)]"
        )}
      >
        {/* "Blueprint" label */}
        <p className="mb-[1px] whitespace-nowrap text-[7.5px] font-semibold leading-none text-stone-900">
          Blueprint
        </p>

        {/* Content lines — varied widths read as document text */}
        <DocLine className="w-full" />
        <DocLine className="w-[22px]" />
        <DocLine className="w-[34px]" />
        <DocLine className="w-full" />
      </div>
    </div>
  )
}
