'use client';

// Figma Node: 1620-1097
// Component: blind-spot-card
// Figma 1620-1097 — stone-100 shell; head row yellow-700; inner white + border + 10px shadow

import { cn } from '@/lib/utils';

export interface BlindSpotCardProps {
  /** Display index, e.g. "01" */
  index: string;
  /** Short label in the header row, e.g. "Consideration" */
  label?: string;
  /** Main title inside the white container */
  title: string;
  /** Description text */
  description: string;
  className?: string;
}

export function BlindSpotCard({
  index,
  label = 'Consideration',
  title,
  description,
  className,
}: BlindSpotCardProps) {
  return (
    <div
      className={cn(
        'relative flex h-full w-full flex-col items-start gap-1 overflow-hidden rounded-[24px] bg-muted dark:bg-surface-container p-1 tracking-normal',
        className
      )}
    >
      <div className="relative flex w-full shrink-0 items-center gap-2 whitespace-nowrap rounded-[20px] px-4 py-2 text-sm font-medium leading-5 text-notice-text">
        <span className="shrink-0">{index}</span>
        <span className="shrink-0">{label}</span>
      </div>

      <div className="flex w-full flex-1 flex-col items-start justify-start gap-1 overflow-hidden rounded-[20px] border border-border bg-card p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]">
        <p className="w-full text-base font-semibold leading-6 text-foreground">
          {title}
        </p>
        <p className="w-full text-sm font-regular leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  );
}
