'use client';

import { cn } from '@/lib/utils';
import { AsciiWorkflow } from '@/components/ui/ascii-motion';

// Figma: canvas node 1754:3757 — outer frame + two stacked containers (top/bottom) for imagery.

export function AuthMarketingPanel({ className }: { className?: string }) {
  return (
    <aside
      className={cn(
        'hidden min-h-0 min-w-0 flex-1 basis-0 flex-col lg:flex',
        className
      )}
    >
      <div className="flex h-full min-h-0 flex-col">
        {/* Bottom image slot — flex-1, rounded-tl/tr 40, shadow.
            Dark surface in both themes (stone-925 light, stone-900 dark) acts as the canvas
            behind the transparent ASCII workflow animation. */}
        <div
          data-slot="auth-marketing-bottom"
          className={cn(
            'relative min-h-0 flex-1 overflow-hidden border border-dashed border-border dark:border-stone-800 mb-6 mt-6 mr-6 rounded-2xl',
            'shadow-[0px_1px_20px_0px_rgba(0,0,0,0.04)]'
          )}
        >
          <AsciiWorkflow />
        </div>
      </div>
    </aside>
  );
}
