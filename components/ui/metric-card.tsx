'use client';

// Figma Node: 1618-2052 (metric-card)
// Component: metric-card
// Figma 1618-2052 — outer stone-50; inner white, border stone-200, soft 10px shadow;
// grid wash top-right; icon tile stone-50 + layered drop shadow

import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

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
        'relative flex items-start overflow-hidden rounded-[24px] bg-stone-50 p-1',
        className
      )}
    >
      <div
        className={cn(
          'relative flex min-w-0 flex-1 flex-col items-start justify-start gap-4 overflow-hidden rounded-[20px] border border-stone-200 bg-white p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]'
        )}
      >
        <div
          className="pointer-events-none absolute -right-12 -top-16 h-[280px] w-[280px] opacity-[0.4]"
          aria-hidden
          style={{
            backgroundImage: `
              linear-gradient(to right, rgb(231 229 228) 1px, transparent 1px),
              linear-gradient(to bottom, rgb(231 229 228) 1px, transparent 1px)
            `,
            backgroundSize: '20px 20px',
            maskImage:
              'radial-gradient(ellipse 70% 65% at 100% 0%, black 0%, transparent 75%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 70% 65% at 100% 0%, black 0%, transparent 75%)',
          }}
        />

        <div className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-lg bg-stone-50 drop-shadow-[0px_1px_1.5px_rgba(0,0,0,0.1),0px_1px_1px_rgba(0,0,0,0.06)]">
          <Icon className="size-4 text-stone-800" strokeWidth={2} />
        </div>

        <div className="relative z-10 flex w-full shrink-0 flex-col items-start gap-1 tracking-normal">
          <p className="w-full text-sm font-medium leading-5 text-[#6a7282]">{label}</p>
          <p className="w-full text-xl font-semibold leading-6 text-stone-800">{value}</p>
        </div>
      </div>
    </div>
  );
}
