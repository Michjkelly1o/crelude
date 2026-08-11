'use client';

/**
 * Client wrapper for the DynamicIslandTOC on the help article page.
 *
 * DynamicIslandTOC needs a `scrollRef` — a ref to the scrollable
 * container. But the article page's scroll container lives inside
 * HelpArticleScroll (a Client Component). We can't share refs across
 * Client Components without a common parent Client Component.
 *
 * Solution: query the DOM directly for the scroll container by id +
 * pass a dummy ref that points to it. Runs on mount via useEffect.
 *
 * Alternative would be to make the entire /help/[slug] page a Client
 * Component, but that loses SEO metadata + static generation. The
 * DOM-query workaround is uglier but preserves SSR benefits.
 */
import { useEffect, useRef, useState } from 'react';
import { DynamicIslandTOC } from '@/components/ui/dynamic-island-toc';

export function TocIslandClient({ contentId }: { contentId: string }) {
  // useState + useEffect so we don't try to query the DOM during SSR.
  const [scrollRef, setScrollRef] = useState<React.RefObject<HTMLElement | null> | null>(
    null,
  );
  const refHolder = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // The scroll container is the closest ancestor with overflow-y-auto.
    // We can query for it by walking up from the article container id.
    const article = document.getElementById(contentId);
    if (!article) return;
    let el: HTMLElement | null = article.parentElement;
    while (el) {
      const style = window.getComputedStyle(el);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') break;
      el = el.parentElement;
    }
    refHolder.current = el;
    // Trigger re-render so DynamicIslandTOC receives the populated ref.
    setScrollRef({ current: refHolder.current });
  }, [contentId]);

  if (!scrollRef) return null;

  return (
    <DynamicIslandTOC
      scrollRef={scrollRef as React.RefObject<HTMLDivElement | null>}
      contentSelector={`#${contentId} h2`}
    />
  );
}
