'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

// Figma Map: 1632-2282 — Default: no fill; active: white + border stone-200 + 10px shadow;
// hover: stone-50 + border + shadow; gap-6px icon–label; rounded-10, px-12 py-8

export type ChildTabType = 'Default' | 'hover' | 'active';

export interface ChildTabProps {
  label: string;
  icon?: LucideIcon;
  type?: ChildTabType;
  onClick?: () => void;
  className?: string;
}

export function ChildTab({
  label,
  icon: Icon,
  type = 'Default',
  onClick,
  className,
}: ChildTabProps) {
  const isActive = type === 'active';
  const isHover = type === 'hover';

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group relative flex items-center justify-center gap-1.5 overflow-hidden rounded-[10px] px-3 py-2 text-sm font-medium leading-5 tracking-normal transition-colors',
        'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0',
        isActive &&
        'border border-border bg-card text-foreground shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
        isHover &&
        'border border-border bg-secondary text-foreground shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
        !isActive &&
        !isHover &&
        'border border-transparent bg-transparent text-muted-foreground shadow-none hover:border-border hover:bg-secondary hover:text-foreground hover:shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] dark:hover:shadow-none dark:hover:border-border dark:hover:bg-muted/50',
        className
      )}
    >
      {Icon && (
        <span className="relative flex size-4 shrink-0 items-center justify-center overflow-hidden">
          <Icon
            className={cn(
              'size-4',
              isActive || isHover
                ? 'text-foreground'
                : 'text-muted-foreground group-hover:text-foreground'
            )}
            strokeWidth={2}
          />
        </span>
      )}
      <span className="relative shrink-0 whitespace-nowrap">{label}</span>
    </button>
  );
}
