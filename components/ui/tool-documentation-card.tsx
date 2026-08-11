'use client';

// Figma Node: 1625-1372 (tool-documentation-card)
// type Default → inner bg-card, type hover → inner bg-secondary
// Hover is handled via CSS group-hover so it works automatically

import { cn } from '@/lib/utils';
import { ExternalLink } from 'lucide-react';

export interface ToolDocumentationCardProps {
  name: string;
  description?: string;
  href?: string;
  className?: string;
}

export function ToolDocumentationCard({
  name,
  description = 'Official tool documentation.',
  href,
  className,
}: ToolDocumentationCardProps) {
  const inner = (
    <div
      className={cn(
        'group relative flex w-full cursor-pointer items-center gap-[4px] overflow-hidden rounded-[24px] bg-muted dark:bg-surface-container p-[4px]',
        className
      )}
    >
      {/* Figma 1815-8279 (mobile) / 1625-1372 (desktop) */}
      <div
        className={cn(
          'relative flex min-w-0 flex-1 flex-col items-start justify-center gap-[4px] overflow-hidden rounded-[20px] border border-border bg-card p-[16px] shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] transition-colors tracking-normal',
          'group-hover:bg-secondary'
        )}
      >
        {/* text-sm/semibold — Figma mobile 14px/600 */}
        <p className="w-full overflow-hidden text-ellipsis text-sm font-semibold leading-5 text-foreground">
          {name}
        </p>
        {/* text-xs/medium — Figma mobile 12px/500, leading-4 (16px) */}
        <p className="w-full overflow-hidden text-ellipsis text-xs font-medium leading-4 text-muted-foreground">
          {description}
        </p>
      </div>

      <div className="relative flex shrink-0 flex-row items-stretch">
        <div className="relative flex h-full items-center justify-center self-stretch rounded-[20px] px-[2px]">
          {/* size-[14px] — Figma mobile icon */}
          <ExternalLink className="size-[14px] text-foreground" strokeWidth={2} aria-hidden />
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="block no-underline">
        {inner}
      </a>
    );
  }

  return inner;
}
