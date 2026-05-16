'use client';

import { cn } from '@/lib/utils';

// Figma: canvas node 1754:3757 — outer frame + two stacked containers (top/bottom) for imagery.

const TOP_SLOT_GRADIENT =
  'radial-gradient(72% 80% at 50% 0%, rgb(41 37 36) 0%, rgb(27 24 23) 40%, rgb(12 10 9) 100%)';

const BOTTOM_SLOT_GRADIENT =
  'radial-gradient(90% 90% at 50% 100%, rgb(41 37 36) 0%, rgb(27 24 23) 45%, rgb(12 10 9) 100%)';

export function AuthMarketingPanel({ className }: { className?: string }) {
  return (
    <aside
      className={cn(
        'hidden min-h-0 min-w-0 flex-1 basis-0 flex-col overflow-hidden lg:flex',
        className
      )}
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-full min-h-0 max-h-full flex-col gap-6 overflow-hidden rounded-[24px] px-6">
          {/* Top image slot — Figma: h-320, rounded-bl/br 40, shadow */}
          <div
            data-slot="auth-marketing-top"
            className={cn(
              'relative w-full shrink-0 overflow-hidden rounded-bl-[40px] rounded-br-[40px]',
              'shadow-[0px_2px_20px_0px_rgba(0,0,0,0.15)]',
              'h-[min(20rem,32svh)] min-h-[160px] sm:h-[min(20rem,38svh)]'
            )}
            style={{ background: TOP_SLOT_GRADIENT }}
          />
          {/* Bottom image slot — flex-1, rounded-tl/tr 40, shadow */}
          <div
            data-slot="auth-marketing-bottom"
            className={cn(
              'relative min-h-0 w-full flex-1 overflow-hidden rounded-tl-[40px] rounded-tr-[40px]',
              'shadow-[0px_2px_20px_0px_rgba(0,0,0,0.15)]'
            )}
            style={{ background: BOTTOM_SLOT_GRADIENT }}
          />
        </div>
      </div>
    </aside>
  );
}
