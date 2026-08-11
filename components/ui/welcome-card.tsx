// Figma: welcome-card — node 1781-3944 (desktop) / 1804-6884 (mobile)
// Inner components: Button (hierarchy="Primary" size="sm") desktop; Link chevron mobile
// Icons: LogOut, Settings, LogIn (lucide-react)

import { ChevronRight, LogIn, LogOut, Settings } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

// ── Isometric stack card sub-component ──────────────────────────
// Each "Stack" tile is a ~98.5px square, skewed -30° then rotated 30° and
// scaled 87% on Y to fake the isometric projection.
//
// Two visual tiers, preserved across themes:
//   • "muted"  — darker tier  → stone-200 (light) / stone-800 (dark)
//   • "subtle" — lighter tier → stone-50  (light) / stone-700 (dark)

type IsometricTileProps = {
  /** Lucide icon centered in the tile */
  icon: React.ReactNode
  /** Body fill tier of the tile */
  fill: "muted" | "subtle"
  className?: string
}

function IsometricTile({ icon, fill, className }: IsometricTileProps) {
  const isMuted = fill === "muted"
  return (
    // Outer positioning wrapper — caller controls absolute placement
    <div
      className={cn(
        "absolute flex h-[98.542px] w-[170.679px] items-center justify-center",
        className
      )}
    >
      {/* Isometric transform shell */}
      <div className="flex-none -skew-x-[30deg] rotate-[30deg] scale-y-[0.87]">
        {/* Tile card */}
        <div
          className={cn(
            "relative flex size-[98.542px] items-center justify-center rounded-[6.875px] p-[5.806px]",
            "bg-white/[0.01] backdrop-blur-[5.806px] shadow-[0px_2px_20px_0px_rgba(0,0,0,0.1)]",
            isMuted
              ? "border-[1.222px] border-border"
              : "border-[1.146px] border-white/30 dark:border-white/10"
          )}
        >
          {/* Card body fill */}
          {/*
            Audit § 2.15 — switched from hardcoded `stone-*` to semantic
            tokens. `bg-muted` (darker) / `bg-card` (lighter) follow the
            design-token palette so a future theme refresh updates them
            automatically. Icon color → `text-muted-foreground`.
          */}
          <div
            className={cn(
              "relative h-full min-w-px flex-1 rounded-[4.583px]",
              isMuted ? "bg-muted" : "bg-card"
            )}
          />
          {/* Centered icon — absolute so it sits above the fill layer */}
          <div className="absolute left-1/2 top-1/2 flex size-[40px] -translate-x-1/2 -translate-y-1/2 items-center justify-center text-muted-foreground">
            {icon}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── WelcomeCard ──────────────────────────────────────────────────

export type WelcomeCardProps = {
  /** User's display name */
  name: string
  /** Sub-heading text */
  subtitle?: string
  /** CTA label */
  ctaLabel?: string
  /** Called when the CTA button is clicked */
  onContinue?: () => void
  className?: string
}

/**
 * WelcomeCard — Figma node 1781-3944
 *
 * Shown after account creation / first sign-in. Displays a personalised
 * welcome message, a subtitle, a "Continue" CTA (Primary sm Button), and
 * a decorative isometric stack of blueprint tiles on the right.
 */
export function WelcomeCard({
  name,
  subtitle = "Start generating blueprints.",
  ctaLabel = "Continue",
  onContinue,
  className,
}: WelcomeCardProps) {
  return (
    // Outer shell — tray surface
    // Mobile: w-[340px] p-[4px]; Desktop: w-[360px] p-[4px]
    <div
      className={cn(
        "flex w-[340px] sm:w-[360px] flex-col items-start rounded-[24px] bg-muted p-[4px] dark:bg-surface-container",
        className
      )}
    >
      {/* Inner card — Figma mobile: pl-[16px] pr-[96px] py-[16px] gap-[8px] */}
      <div className="relative flex w-full shrink-0 items-center gap-[8px] overflow-clip rounded-[20px] border border-border bg-card py-[16px] pl-[16px] pr-[96px] shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]">
        {/* Left: text + CTA */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-[12px]">
          {/* Text block — Figma mobile: title text-sm/medium, desc text-xs */}
          <div className="flex w-full flex-col items-start gap-[2px]">
            <p className="w-full text-sm font-medium leading-5 text-foreground">
              Welcome, {name}
            </p>
            <p className="w-full text-xs font-normal leading-4 text-muted-foreground">
              Your account is ready, {subtitle}
            </p>
          </div>

          {/* CTA — Figma mobile: plain link with ChevronRight (no border/bg) */}
          <button
            type="button"
            onClick={onContinue}
            className="flex items-center gap-[6px] text-sm font-medium leading-5 text-foreground"
          >
            {ctaLabel}
            <ChevronRight className="size-4 shrink-0" strokeWidth={2} />
          </button>
        </div>

        {/* Isometric visual — scaled for the narrower mobile card */}
        <div
          className="absolute left-[210px] top-1/2 h-[160px] w-[145px] -translate-y-1/2"
          aria-hidden="true"
        >
          <IsometricTile
            icon={<LogIn size={29} strokeWidth={2} />}
            fill="muted"
            className="left-[20px] top-0 z-3"
          />
          <IsometricTile
            icon={<Settings size={29} strokeWidth={2} />}
            fill="subtle"
            className="left-[10px] top-[40px] z-2"
          />
          <IsometricTile
            icon={<Settings size={29} strokeWidth={2} />}
            fill="subtle"
            className="left-0 top-[80px] z-1"
          />
          <IsometricTile
            icon={<LogOut size={29} strokeWidth={2} />}
            fill="muted"
            className="left-[10px] top-[120px] z-0"
          />
        </div>
      </div>
    </div>
  )
}
