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
        'group relative flex shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-[14px] px-3 py-2 text-sm font-medium leading-5 tracking-normal transition-colors',
        'outline-none focus-visible:ring-2 focus-visible:ring-stone-300 focus-visible:ring-offset-0',
        isActive &&
          'border border-stone-200 bg-white text-stone-800 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
        isHover &&
          'border border-stone-200 bg-stone-50 text-stone-800 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
        !isActive &&
          !isHover &&
          'border border-transparent bg-transparent text-[#6a7282] shadow-none hover:border-stone-200 hover:bg-stone-50 hover:text-stone-800 hover:shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
        className
      )}
    >
      {Icon && (
        <span className="relative flex size-4 shrink-0 items-center justify-center overflow-hidden">
          <Icon
            className={cn(
              'size-4',
              isActive || isHover
                ? 'text-stone-800'
                : 'text-[#6a7282] group-hover:text-stone-800'
            )}
            strokeWidth={2}
          />
        </span>
      )}
      <span className="relative shrink-0 whitespace-nowrap">{label}</span>
    </button>
  );
}
