'use client';

// Figma Node: 1625-1392 (tool-card)
// type Default → inner bg-white, type hover → inner bg-stone-50
// Hover is handled via CSS group-hover so it works without manual prop

import { cn } from '@/lib/utils';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useState, useMemo } from 'react';
import { buildStackLogoCandidates, inferWebsiteFromLogoUrl } from '@/lib/logo-url';

/** Keeps Recommended Stack cards a uniform height: short copy + at most three lines. */
const RECOMMENDED_STACK_WHY_MAX_CHARS = 130;

function truncateRecommendedStackWhy(raw: string): string {
  const t = raw.replace(/\s+/g, ' ').trim();
  if (t.length <= RECOMMENDED_STACK_WHY_MAX_CHARS) return t;
  return `${t.slice(0, RECOMMENDED_STACK_WHY_MAX_CHARS - 1).trimEnd()}…`;
}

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

/** Logo with multi-candidate fallback — mirrors StackLogo in TextBlueprint */
function ToolLogo({ logoUrl, name, websiteUrl }: { logoUrl?: string; name: string; websiteUrl?: string }) {
  const candidates = useMemo(
    () => buildStackLogoCandidates(logoUrl ?? '', websiteUrl ?? '', 'light'),
    [logoUrl, websiteUrl]
  );
  const [idx, setIdx] = useState(0);

  if (!candidates.length || idx >= candidates.length) {
    return (
      <div className="flex size-9 shrink-0 items-center justify-center rounded-[7.2px] bg-stone-100">
        <span className="text-base font-semibold uppercase leading-none text-stone-400">
          {name[0]}
        </span>
      </div>
    );
  }

  return (
    <div className="relative size-7 shrink-0 overflow-hidden rounded-[8px]">
      <img
        src={candidates[idx]}
        alt={name}
        className="pointer-events-none absolute inset-0 size-full rounded-[7.2px] object-cover"
        onError={() => setIdx((k) => k + 1)}
      />
    </div>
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
  const descriptionDisplay = useMemo(
    () => truncateRecommendedStackWhy(description),
    [description]
  );
  const card = (
    <div
      className={cn(
        'group relative flex w-full cursor-pointer flex-col items-start gap-1 overflow-hidden rounded-[24px] bg-stone-100 p-1',
        className
      )}
    >
      {/* Inner card — Figma 1625-1392 */}
      <div
        className={cn(
          'relative flex w-full shrink-0 flex-col items-start justify-center gap-3 overflow-hidden rounded-[20px] border border-stone-200 bg-white p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] transition-colors',
          'group-hover:bg-stone-50'
        )}
      >
        <div className="relative flex w-full shrink-0 items-center gap-3">
          <ToolLogo logoUrl={logoUrl} name={name} websiteUrl={websiteUrl} />

          <p className="min-w-0 flex-1 text-base font-semibold leading-6 text-stone-800">{name}</p>

          <ExternalLink className="size-4 shrink-0 text-stone-800" strokeWidth={2} aria-hidden />
        </div>

        <p className="line-clamp-3 min-h-[3.75rem] w-full max-w-full text-sm font-regular leading-5 tracking-normal text-[#6a7282]">
          {descriptionDisplay}
        </p>
      </div>

      <div className="relative flex w-full shrink-0 items-center justify-between px-4 py-2">
        <p className="whitespace-nowrap text-xs font-medium leading-5 tracking-normal text-[#6a7282]">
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
      <a href={href} target="_blank" rel="noopener noreferrer" className="block no-underline">
        {card}
      </a>
    );
  }

  return card;
}
