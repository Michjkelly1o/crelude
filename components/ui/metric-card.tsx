'use client';

// Figma Node: 1618-2052 (metric-card)
// Component: metric-card
// Figma 1618-2052 — outer stone-50; inner white, border stone-200, soft 10px shadow;
// dotted-glow wash on the right side; icon tile stone-50 + layered drop shadow

import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { DottedGlowBackground } from '@/components/ui/dotted-glow-background';

export interface MetricCardProps {
  /** Label text, e.g. "Complexity" */
  label: string;
  /** Value text, e.g. "Low" */
  value: string;
  /** Lucide icon for the icon box */
  icon: LucideIcon;
  className?: string;
}

export function MetricCard({ label, value, icon: Icon, className }: MetricCardProps) {
  return (
    <div
      className={cn(
        // Outer: stone-50 bg, p-[4px], rounded-[24px] — Figma 1802:9585
        'relative flex items-start overflow-hidden rounded-[24px] bg-secondary dark:bg-surface-container p-[4px]',
        className
      )}
    >
      <div
        className={cn(
          // Inner: white bg, border stone-200, px-[16px] py-[12px], gap-[16px], rounded-[20px]
          'relative flex min-w-0 flex-1 flex-col items-start gap-[16px] overflow-hidden rounded-[20px] border border-border bg-card px-[16px] py-[12px] shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]'
        )}
      >
        {/* Dotted glow decoration */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-0 w-[50%]"
          aria-hidden
          style={{
            maskImage: 'linear-gradient(to left, black 30%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to left, black 30%, transparent 100%)',
          }}
        >
          <DottedGlowBackground
            gap={10}
            radius={1.2}
            opacity={0.6}
            speedScale={0.5}
            color="rgb(120,113,108)"
            darkColor="rgba(193, 190, 189, 1)"
            glowColor="rgb(168,162,158)"
            darkGlowColor="rgb(245,245,244)"
          />
        </div>

        {/* Icon tile: size-[28px], rounded-[8px], stone-50 bg, drop-shadow — Figma */}
        <div className="relative z-10 flex size-[28px] shrink-0 items-center justify-center rounded-[8px] bg-secondary border border-border drop-shadow-[0px_1px_1.5px_rgba(0,0,0,0.1),0px_1px_1px_rgba(0,0,0,0.06)]">
          <Icon className="size-4 text-foreground" strokeWidth={2} />
        </div>

        {/* Label + value */}
        <div className="relative z-10 flex w-full shrink-0 flex-col items-start tracking-normal">
          {/* text-xs/medium — Figma font/size/xs font/weight/medium */}
          <p className="w-full text-xs font-medium leading-4 text-muted-foreground">{label}</p>
          {/* text-base/semibold — Figma font/size/base font/weight/semibold */}
          <p className="w-full text-base font-semibold leading-6 text-foreground">{value}</p>
        </div>
      </div>
    </div>
  );
}
