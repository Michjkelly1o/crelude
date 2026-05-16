'use client';

// Figma Node: 1625-1372 (tool-documentation-card)
// type Default → inner bg-white, type hover → inner bg-stone-50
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
        'group relative flex w-full cursor-pointer items-center gap-1 overflow-hidden rounded-[24px] bg-stone-100 p-1',
        className
      )}
    >
      {/* Figma 1625-1372 */}
      <div
        className={cn(
          'relative flex min-w-0 flex-1 flex-col items-start justify-center gap-1 overflow-hidden rounded-[20px] border border-stone-200 bg-white p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] transition-colors tracking-normal',
          'group-hover:bg-stone-50'
        )}
      >
        <p className="w-full overflow-hidden text-ellipsis text-base font-semibold leading-6 text-stone-800">
          {name}
        </p>
        <p className="w-full overflow-hidden text-ellipsis text-sm font-regular leading-5 text-[#6a7282]">
          {description}
        </p>
      </div>

      <div className="relative flex shrink-0 flex-row items-stretch">
        <div className="relative flex h-full items-center justify-center self-stretch rounded-[20px] px-2">
          <ExternalLink className="size-4 text-stone-800" strokeWidth={2} aria-hidden />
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
