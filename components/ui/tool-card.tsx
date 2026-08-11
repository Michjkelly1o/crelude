'use client';

// Figma Node: 1625-1392 (tool-card)
// type Default → inner bg-card, type hover → inner bg-secondary
// Hover is handled via CSS group-hover so it works without manual prop

import { cn } from '@/lib/utils';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ToolLogo as SharedToolLogo } from '@/components/ui/tool-logo';

export type ToolCardType = 'Default' | 'hover';

export interface ToolCardProps {
  name: string;
  description: string;
  category: string;
  tier?: string;
  logoUrl?: string;
  /** Website URL used to infer logo fallbacks */
  websiteUrl?: string;
  href?: string;
  className?: string;
}

/**
 * Local wrapper over the shared `<SharedToolLogo>` — keeps the in-file
 * call site simple. Uses the standard size (28px / `size-7`) that matches
 * the previous local implementation's dimensions.
 */
function ToolLogo({ logoUrl, name, websiteUrl }: { logoUrl?: string; name: string; websiteUrl?: string }) {
  return (
    <SharedToolLogo
      logoUrl={logoUrl}
      websiteUrl={websiteUrl}
      displayName={name}
      className="size-7 rounded-[8px]"
    />
  );
}

export function ToolCard({
  name,
  description,
  category,
  tier,
  logoUrl,
  websiteUrl,
  href,
  className,
}: ToolCardProps) {
  const card = (
    <div
      className={cn(
        'group relative flex h-full w-full cursor-pointer flex-col items-start gap-1 overflow-hidden rounded-[24px] bg-muted dark:bg-surface-container p-1',
        className
      )}
    >
      {/* Inner card — Figma 1625-1392 */}
      <div
        className={cn(
          'relative flex w-full flex-1 flex-col items-start justify-start gap-3 overflow-hidden rounded-[20px] border border-border bg-card p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] transition-colors',
          'group-hover:bg-secondary'
        )}
      >
        <div className="relative flex w-full shrink-0 items-center gap-3">
          <ToolLogo logoUrl={logoUrl} name={name} websiteUrl={websiteUrl} />

          <p className="min-w-0 flex-1 text-base font-semibold leading-6 text-foreground">{name}</p>

          <ExternalLink className="size-4 shrink-0 text-foreground" strokeWidth={2} aria-hidden />
        </div>

        <p className="w-full max-w-full text-sm font-regular leading-5 tracking-normal text-muted-foreground">
          {description}
        </p>
      </div>

      <div className="relative flex w-full shrink-0 items-center justify-between px-4 py-2">
        <p className="whitespace-nowrap text-xs font-medium leading-5 tracking-normal text-muted-foreground">
          {category}
        </p>
        {tier && (
          <Badge
            label={tier}
            color="Primary-2"
            icon="Icon left"
            size="sm"
          />
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="block h-full no-underline">
        {card}
      </a>
    );
  }

  return card;
}
