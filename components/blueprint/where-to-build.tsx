'use client';

/**
 * WhereToBuild — tertiary "where do I build this?" recommendation.
 *
 * Renders as an INNER card inside the existing `ArchitectNoteCard` outer
 * wrapper, as a sibling of the executive-summary card and the architect-
 * advisory detail panel. The outer chrome (`rounded-[24px] border p-1`)
 * already belongs to the parent — this component owns only the inner card
 * (`rounded-[20px] border p-5`), matching the chrome of its sibling cards
 * for a unified visual family.
 *
 * Layout: title on the left, 3 logo tiles on the right. NO description,
 * NO sub-title, NO icon — keeps the tertiary visual weight locked in
 * spec § 7.0.
 *
 * The recommendation is computed at render time via `recommendWorkspace()` —
 * no DB column, no API call, no persistence. Follows version preview /
 * promote / regenerate state automatically since it reads only the props
 * that are already on screen.
 *
 * Logo rendering goes through the SHARED `<ToolLogo>` component so the
 * same tool's brand mark looks identical here, in Recommended Tech Stack,
 * in the workflow dependency tiles, and anywhere else logos appear.
 */

import { useMemo } from 'react';

import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ToolLogo } from '@/components/ui/tool-logo';
import { recommendWorkspace } from '@/lib/workspace-recommendation/recommend';
import type { Platform } from '@/lib/workspace-recommendation/types';
import type { Blueprint } from '@/lib/types';

interface WhereToBuildProps {
  canonicalStack?: Blueprint['canonical_stack'];
  comfortLevel?: Blueprint['comfort_level'];
  primaryGoal?: Blueprint['primary_goal'];
}

export function WhereToBuild({
  canonicalStack,
  comfortLevel,
  primaryGoal,
}: WhereToBuildProps) {
  // Memoize so a parent re-render (e.g. theme flip) doesn't re-walk the
  // catalog. Inputs are stable across most renders; the recommendation
  // result is small but the resolution touches every stack entry.
  const recommendation = useMemo(
    () =>
      recommendWorkspace({
        canonical_stack: canonicalStack,
        comfort_level: comfortLevel,
        primary_goal: primaryGoal,
      }),
    [canonicalStack, comfortLevel, primaryGoal],
  );

  // No recommendation possible → render nothing. Spec § 5.1 + § 7.7.
  if (!recommendation) return null;

  return (
    // Inner card chrome — matches the executive-summary and advisory-detail
    // sibling cards inside `ArchitectNoteCard`'s outer wrapper. Same
    // border radius, same padding, same border token. No own shadow because
    // the outer wrapper already provides the visual container.
    <div className="rounded-[20px] border border-border p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-base font-medium leading-6 text-foreground">
          Where to build it
        </p>
        <TooltipProvider>
          <div className="flex shrink-0 items-center gap-2">
            {recommendation.platforms.map((platform) => (
              <PlatformTile key={platform.id} platform={platform} />
            ))}
          </div>
        </TooltipProvider>
      </div>
    </div>
  );
}

/**
 * Clickable platform tile. The LOGO ITSELF goes through the shared
 * `<ToolLogo>` so it renders identically to every other tool logo in the
 * app. This wrapper only adds the external-link semantics (focus ring,
 * tooltip, `target="_blank"` + `noopener noreferrer`).
 */
function PlatformTile({ platform }: { platform: Platform }) {
  // Phase 2 hook: when `affiliateUrl` is populated and we flip the toggle,
  // swap the href here. v1 always uses `website`.
  const href = platform.website;

  return (
    <Tooltip>
      <TooltipTrigger
        render={(props) => (
          <a
            {...props}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${platform.displayName} (opens in new tab)`}
            className={cn(
              'shrink-0 rounded-lg',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
            )}
          >
            <ToolLogo
              websiteUrl={platform.website}
              displayName={platform.displayName}
            />
          </a>
        )}
      />
      <TooltipContent side="top">{platform.displayName}</TooltipContent>
    </Tooltip>
  );
}
