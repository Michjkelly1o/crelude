'use client';

/**
 * Minimal shadcn-style Progress primitive.
 *
 * We didn't pull in `@radix-ui/react-progress` because a progress bar is one
 * div + width math + ARIA — adding a dep for that would be silly. API
 * matches the shadcn signature (`value` 0–100, optional `max`) so swapping
 * in the Radix-backed component later is a drop-in.
 */

import * as React from 'react';
import { cn } from '@/lib/utils';

interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Current value, defaults to 0. Clamped to [0, max]. */
  value?: number;
  /** Upper bound, defaults to 100. */
  max?: number;
  /** Class for the inner fill bar (e.g. to change its color). */
  indicatorClassName?: string;
}

export const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, value = 0, max = 100, indicatorClassName, ...props }, ref) => {
    const clamped = Math.min(Math.max(value, 0), max);
    const pct = max === 0 ? 0 : (clamped / max) * 100;
    return (
      <div
        ref={ref}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={clamped}
        className={cn(
          'relative h-1.5 w-full overflow-hidden rounded-full bg-muted',
          className
        )}
        {...props}
      >
        <div
          className={cn(
            'h-full rounded-full bg-foreground transition-[width] duration-300 ease-out',
            indicatorClassName
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    );
  }
);
Progress.displayName = 'Progress';
