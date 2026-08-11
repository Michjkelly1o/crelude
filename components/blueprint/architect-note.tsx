'use client';

import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  BadgeCheck,
  CircleMinus,
  CirclePlus,
  Compass,
  FileText,
  ListTodo,
  PencilLine,
} from 'lucide-react';
import { HeroMetricsCards } from '@/components/HeroMetricsCards';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { parseArchitectAdvisoryMarkdown } from '@/lib/pipeline/architect-note-parse';
import type { ParsedArchitectNote } from '@/lib/pipeline/architect-note-parse';
import { WhereToBuild } from '@/components/blueprint/where-to-build';
import type { Blueprint } from '@/lib/types';
import type { HeroMetrics } from '@/lib/types';

function ArchitectNoteDetailPanel({ parsed }: { parsed: ParsedArchitectNote }) {
  if (parsed.format === 'legacy' && parsed.legacyBody) {
    return (
      <div className="rounded-[20px] border border-border bg-card p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]">
        <div className="prose prose-sm max-w-none text-muted-foreground prose-headings:text-foreground prose-p:text-prose prose-p:leading-6 prose-p:font-medium">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{parsed.legacyBody}</ReactMarkdown>
        </div>
      </div>
    );
  }

  const showBody =
    parsed.requestedStack ||
    parsed.adjustments ||
    parsed.recommendedTools ||
    parsed.rationale ||
    parsed.inShort;

  if (!showBody) return null;

  return (
    <div className="flex flex-col gap-4 rounded-[20px] border border-border p-5">
      {parsed.requestedStack ? (
        <div className="flex gap-2">
          <div className="flex shrink-0 items-start py-1">
            <ListTodo className="size-4 text-foreground" strokeWidth={2} aria-hidden />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-base font-medium leading-6 text-foreground">Requested stack</p>
            <p className="text-sm font-regular leading-5 text-muted-foreground">{parsed.requestedStack}</p>
          </div>
        </div>
      ) : null}

      {parsed.recommendedTools && !parsed.requestedStack ? (
        <div className="flex gap-2">
          <div className="flex shrink-0 items-start py-1">
            <ListTodo className="size-4 text-foreground" strokeWidth={2} aria-hidden />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-base font-medium leading-6 text-foreground">Recommended tools</p>
            <p className="text-sm font-regular leading-5 text-muted-foreground">{parsed.recommendedTools}</p>
          </div>
        </div>
      ) : null}

      {parsed.adjustments &&
        (parsed.adjustments.added.length > 0 || parsed.adjustments.removed.length > 0) ? (
        <div className="flex gap-2">
          <div className="flex shrink-0 items-start py-1">
            <BadgeCheck className="size-4 text-foreground" strokeWidth={2} aria-hidden />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-base font-medium leading-6 text-foreground">Recommended adjustments</p>
            {parsed.adjustments.added.map((tool) => (
              <div key={`add-${tool}`} className="flex items-center gap-1">
                <CirclePlus className="size-3.5 shrink-0 text-diff-added-text" strokeWidth={2} aria-hidden />
                <p>
                  <span className="text-diff-added-text text-sm font-medium leading-5">Added: </span>
                  <span className="text-muted-foreground text-sm font-regular leading-5">{tool}</span>
                </p>
              </div>
            ))}
            {parsed.adjustments.removed.map((tool) => (
              <div key={`rem-${tool}`} className="flex items-center gap-1">
                <CircleMinus className="size-3.5 shrink-0 text-diff-removed-text" strokeWidth={2} aria-hidden />
                <p>
                  <span className="text-diff-removed-text text-sm font-medium leading-5">Removed: </span>
                  <span className="text-muted-foreground text-sm font-regular leading-5">{tool}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {parsed.rationale || parsed.inShort ? (
        <div className="flex gap-2">
          <div className="flex shrink-0 items-start py-1">
            <FileText className="size-4 text-foreground" strokeWidth={2} aria-hidden />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-base font-medium leading-6 text-foreground">Architectural rationale</p>
            {parsed.rationale ? (
              <p className="text-sm font-regular leading-5 text-muted-foreground">{parsed.rationale}</p>
            ) : null}
            {parsed.inShort ? (
              <p className="text-sm font-regular leading-5 text-muted-foreground">{parsed.inShort}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ArchitectNoteCard({
  executiveSummaryMd,
  advisoryMarkdown,
  canonicalStack,
  comfortLevel,
  primaryGoal,
}: {
  executiveSummaryMd: string;
  advisoryMarkdown: string | null;
  /** Drives the "Where to build it" inner card. Omit to suppress that subsection. */
  canonicalStack?: Blueprint['canonical_stack'];
  comfortLevel?: Blueprint['comfort_level'];
  primaryGoal?: Blueprint['primary_goal'];
}) {
  const parsed = useMemo(
    () => (advisoryMarkdown?.trim() ? parseArchitectAdvisoryMarkdown(advisoryMarkdown) : null),
    [advisoryMarkdown]
  );

  const hasExecutive = Boolean(executiveSummaryMd.trim());
  const hasAdvisory = Boolean(advisoryMarkdown?.trim());
  // Detect whether the recommendation will render anything. If
  // `canonicalStack` is missing or empty, `recommendWorkspace()` returns
  // null and `<WhereToBuild>` renders nothing — in which case the outer
  // wrapper should still close cleanly without an empty trailing slot.
  const hasWhereToBuild = Boolean(canonicalStack && canonicalStack.length > 0);

  if (!hasExecutive && !hasAdvisory && !hasWhereToBuild) return null;

  return (
    <div className="not-prose flex flex-col gap-1 rounded-[24px] border border-border p-1">
      <div className="flex items-center gap-3 rounded-[20px] border border-border bg-card p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary border border-border drop-shadow-[0px_1px_5px_rgba(0,0,0,0.05)]">
          <Compass className="size-4 text-foreground" strokeWidth={2} aria-hidden />
        </div>
        <p className="text-base font-semibold leading-6 text-foreground">Architect&apos;s note</p>
      </div>

      {hasExecutive ? (
        <div className="rounded-[20px] border border-border p-5">
          <div className="prose prose-sm max-w-none text-base font-medium leading-6 text-foreground prose-p:mb-3 prose-p:last:mb-0">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{executiveSummaryMd}</ReactMarkdown>
          </div>
        </div>
      ) : null}

      {parsed ? <ArchitectNoteDetailPanel parsed={parsed} /> : null}

      {/* "Where to build it" — final inner card. Lives INSIDE the outer
          wrapper so it shares the architect-note visual family. The
          component returns null when `recommendWorkspace()` produces no
          recommendation (empty stack, all-custom tools), so guarded
          rendering here would just hide an empty slot. */}
      <WhereToBuild
        canonicalStack={canonicalStack}
        comfortLevel={comfortLevel}
        primaryGoal={primaryGoal}
      />
    </div>
  );
}

export function ExecutiveBlueprintSection({
  content,
  heroMetrics,
  architectAdvisory,
  canonicalStack,
  comfortLevel,
  primaryGoal,
}: {
  content: string;
  heroMetrics?: HeroMetrics | null;
  architectAdvisory?: string | null;
  /** Forwarded to `ArchitectNoteCard` for the WhereToBuild inner card. */
  canonicalStack?: Blueprint['canonical_stack'];
  comfortLevel?: Blueprint['comfort_level'];
  primaryGoal?: Blueprint['primary_goal'];
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-full items-center gap-3">
        <FeaturedIcon icon={PencilLine} type="sm" className="shrink-0" />
        <h2 className="text-lg font-semibold tracking-normal text-foreground">Executive Blueprint</h2>
      </div>
      {heroMetrics ? <HeroMetricsCards metrics={heroMetrics} /> : null}
      <ArchitectNoteCard
        executiveSummaryMd={content}
        advisoryMarkdown={architectAdvisory ?? null}
        canonicalStack={canonicalStack}
        comfortLevel={comfortLevel}
        primaryGoal={primaryGoal}
      />
    </div>
  );
}
