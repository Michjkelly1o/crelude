'use client';

/**
 * ToolLogo — the SINGLE source of truth for rendering a tool's brand logo.
 *
 * Every section of the app that displays a tool logo (Recommended Tech
 * Stack, workflow dependency tiles, Where-to-Build, tool cards) MUST go
 * through this component. Multiple sibling implementations existed before
 * and produced visibly different results for the same tool — same brand
 * cropped in one place, full image in another, light variant somewhere,
 * theme-aware elsewhere. This consolidates them.
 *
 * Guarantees:
 *   - Same `websiteUrl` → same image URL → same pixels rendered
 *   - `object-contain` everywhere → brand mark always preserved whole
 *   - Theme-aware by default (`uiTheme` from `next-themes`)
 *   - Consistent fallback (`Layers` icon on `bg-primary/10`)
 *
 * Two opt-in overrides for edge cases:
 *   - `proxied` — route image through the same-origin `/api/logo` proxy.
 *     Required when the parent will be captured by `html-to-image` (PNG
 *     export of the workflow canvas).
 *   - `forceLightTheme` — always request the light-theme logo from
 *     logo.dev regardless of UI theme. Needed when the surrounding
 *     container has a fixed light backdrop (e.g. template cards with
 *     pastel accent colors) where the dark variant would clash.
 */

import { useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { Layers } from 'lucide-react';

import { cn } from '@/lib/utils';
import { buildStackLogoCandidates } from '@/lib/logo-url';

export interface ToolLogoProps {
  /** Tool's website (e.g. `"https://n8n.io"`). Primary source for the brand domain. */
  websiteUrl?: string;
  /**
   * Pre-built logo URL from the catalog (e.g. a `logo.dev` URL with size
   * params). Use this when available — it lets logo.dev pick the right
   * sub-path. When empty, the component falls back to `websiteUrl`.
   */
  logoUrl?: string;
  /** Used for the `alt` attribute and (future) screen-reader labels. */
  displayName?: string;
  /**
   * Tailwind size classes for the OUTER container. Defaults to
   * `"h-8 w-8"` (32px). Override per call site for visual proportions.
   */
  className?: string;
  /**
   * Route the image through the same-origin `/api/logo` proxy. Required
   * for any container captured by `html-to-image` (e.g. the workflow
   * canvas PNG export). Default: `false`.
   */
  proxied?: boolean;
  /**
   * Always request the light-theme logo regardless of UI theme. Use ONLY
   * when the surrounding container has a fixed light backdrop (e.g.
   * pastel-accent template cards). Default: `false` (theme-adaptive).
   */
  forceLightTheme?: boolean;
}

export function ToolLogo({
  websiteUrl,
  logoUrl,
  displayName,
  className,
  proxied = false,
  forceLightTheme = false,
}: ToolLogoProps) {
  const { resolvedTheme } = useTheme();

  // next-themes returns `resolvedTheme === undefined` on the very first
  // render (SSR + the initial client render, before its mount cycle runs).
  // Reading `resolvedTheme === 'dark'` against undefined evaluates to
  // false, which would silently request the `theme=light` variant from
  // logo.dev — the LIGHT-BACKGROUND variant, which IS the colored / dark
  // version of the logo. On a dark UI background that reads as "dark
  // logo on dark canvas" (the OpenAI white-on-black vs dark-on-black bug
  // the user reported). The `mounted` gate defers rendering the <img>
  // until the theme is known, so we never request the wrong variant.
  // `forceLightTheme` bypasses the gate because its caller (the pastel-
  // accent template card) doesn't depend on the resolved theme.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const themeKnown = forceLightTheme || mounted;
  const uiTheme: 'light' | 'dark' = forceLightTheme
    ? 'light'
    : resolvedTheme === 'dark'
      ? 'dark'
      : 'light';

  const candidates = useMemo(
    () => buildStackLogoCandidates(logoUrl ?? '', websiteUrl ?? '', uiTheme),
    [logoUrl, websiteUrl, uiTheme],
  );

  const [idx, setIdx] = useState(0);
  const showFallback = idx >= candidates.length;

  const containerClass = cn(
    'flex shrink-0 items-center justify-center overflow-hidden rounded-lg',
    className ?? 'h-8 w-8',
  );

  // Theme not resolved yet — render the same fallback-shaped placeholder
  // (neutral primary tint) instead of guessing a variant. Once mounted
  // the real <img> takes over without a layout shift.
  if (!themeKnown) {
    return <div className={cn(containerClass, 'bg-primary/10')} aria-hidden />;
  }

  if (showFallback) {
    return (
      <div className={cn(containerClass, 'bg-primary/10')}>
        <Layers className="size-4 text-primary" aria-hidden />
      </div>
    );
  }

  const src = proxied
    ? `/api/logo?url=${encodeURIComponent(candidates[idx])}`
    : candidates[idx];

  return (
    <div className={containerClass}>
      <img
        src={src}
        alt={displayName ?? ''}
        className="h-full w-full object-contain"
        onError={() => setIdx((k) => k + 1)}
      />
    </div>
  );
}
