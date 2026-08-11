'use client';

/**
 * Scrollable container for the /help/[slug] page. Client Component so
 * we can use `useRef` (Server Components can't create refs) — the ref
 * is what `DynamicIslandTOC` needs to scan for headings.
 *
 * The parent page (`app/help/[slug]/page.tsx`) remains a Server
 * Component (needed for `generateMetadata` + `generateStaticParams` +
 * per-request DB queries). This wrapper hosts just the interactive
 * scroll behavior.
 *
 * Same layout as LegalLayout's scrollable root — `h-svh flex-col` on
 * the outer, `flex-1 overflow-y-auto` here — so mobile viewport
 * behavior stays consistent across all content pages.
 */
import { useRef } from 'react';

export function HelpArticleScroll({ children }: { children: React.ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain">
      {children}
    </div>
  );
}
