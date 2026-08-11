'use client';

import {
  useState,
  useEffect,
  useRef,
  useMemo,
  RefObject,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────────────────

type HeadingData = {
  id: string;
  text: string;
  level: number;
  element: HTMLElement;
};

// ── Animation config — matches app spring/ease conventions ────────────────────

const islandEase = [0.22, 1, 0.36, 1] as const;
const islandTransition = { type: 'tween' as const, ease: islandEase, duration: 0.45 };

// ── Scroll-progress ring ───────────────────────────────────────────────────────

function ProgressRing({ percentage }: { percentage: number }) {
  const size = 24;
  const stroke = 2.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (percentage / 100) * circ;

  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0" aria-hidden>
      {/* Track */}
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
      {/* Progress */}
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--foreground)"
        strokeWidth={stroke}
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        strokeLinecap="round"
      />
    </svg>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export interface DynamicIslandTOCProps {
  /**
   * Ref to the scrollable container (overflow-y-auto div).
   * Scroll spy + progress track this element, not window.
   */
  scrollRef: RefObject<HTMLDivElement | null>;
  /** CSS selector to scan for headings inside the content area. */
  contentSelector?: string;
  /** Only renders on mobile (lg breakpoint check happens via CSS). */
  className?: string;
}

export function DynamicIslandTOC({
  scrollRef,
  contentSelector = '#text-blueprint-content h2',
  className,
}: DynamicIslandTOCProps) {
  const [headings, setHeadings] = useState<HeadingData[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [progress, setProgress] = useState(0);

  // ── Scan headings — queries directly within scrollRef (no ID lookup needed) ──
  useEffect(() => {
    // Derive the element-level selector from contentSelector.
    // e.g. '#privacy-content h2' → 'h2'
    //      'h2'               → 'h2'
    const tagSelector = contentSelector.replace(/^#[\w-]+\s+/, '').trim() || 'h2';

    const scan = () => {
      // Always query within the scrollable container — more reliable than
      // document.querySelectorAll('#id ...') which can fail if the id isn't
      // yet in the DOM or the selector string has a stale id.
      const root: Element | Document = scrollRef.current ?? document;
      const els = Array.from(root.querySelectorAll(tagSelector)) as HTMLElement[];
      if (els.length === 0) return; // nothing yet — wait for next rescan

      // Track every id used as a TOC key in this scan so we can suffix
      // collisions. Two ways this collides in practice:
      //   1. Two headings whose text slugs to the same string — e.g.
      //      "Financial Forecast" + "Financial Forecast Summary" both
      //      auto-generate `financial-forecast` here.
      //   2. Two headings with the same hand-assigned `id` attribute.
      // Either way React warns about duplicate keys and the second
      // entry's active-id tracking + scroll-to logic stops working.
      //
      // Strategy: on collision, we suffix the in-memory TOC key only
      // (`financial-forecast`, `financial-forecast-2`, …). We do NOT
      // rewrite a hand-assigned DOM `id` to a suffix, because other
      // code (deep links, anchor scrolls, e2e selectors) may target
      // that id directly. The DOM id stays put; the TOC key is
      // disambiguated internally. Scroll-to uses the element ref so
      // it remains correct in every case.
      const usedKeys = new Set<string>();
      const data: HeadingData[] = els
        .filter((el) => !el.hasAttribute('data-toc-ignore'))
        .map((el, i) => {
          // Auto-assign DOM id if missing. We pick the first available
          // suffix here too so two text-equal headings without ids end
          // up with distinct DOM ids (the second one becomes
          // `financial-forecast-2` in the DOM, matching what the TOC
          // sees, which keeps deep-link scrolling honest).
          if (!el.id) {
            const base =
              el.textContent
                ?.toLowerCase()
                .replace(/\s+/g, '-')
                .replace(/[^\w-]/g, '') || `toc-${i}`;
            let candidate = base;
            let n = 2;
            while (usedKeys.has(candidate)) {
              candidate = `${base}-${n}`;
              n++;
            }
            el.id = candidate;
          }

          // Derive a unique TOC key. For auto-assigned ids the
          // collision-avoidance above already guarantees uniqueness; for
          // hand-assigned ids that happen to collide, suffix the key
          // here without touching the DOM.
          let key = el.id;
          let n = 2;
          while (usedKeys.has(key)) {
            key = `${el.id}-${n}`;
            n++;
          }
          usedKeys.add(key);

          const depthAttr = el.getAttribute('data-toc-depth');
          let level = 2;
          if (depthAttr) {
            level = parseInt(depthAttr, 10);
          } else {
            const tag = el.tagName.toUpperCase();
            if (tag.startsWith('H') && tag.length === 2) level = parseInt(tag[1], 10);
          }
          const text = el.getAttribute('data-toc-title') || el.textContent || 'Section';
          return { id: key, text, level, element: el };
        });

      // Keep DOM order
      data.sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
      );
      // Only update when the heading set actually changes — keeps the
      // MutationObserver below from causing render loops (the id auto-assign
      // is itself a DOM mutation).
      setHeadings((prev) =>
        prev.length === data.length && prev.every((p, i) => p.id === data[i].id)
          ? prev
          : data
      );
    };

    // Scan now + safety-net rescans, then stay in sync via a MutationObserver
    // so EVERY heading is captured even if sections mount late or change.
    scan();
    const t1 = setTimeout(scan, 200);
    const t2 = setTimeout(scan, 700);
    const target = scrollRef.current ?? document.body;
    const observer = new MutationObserver(() => scan());
    observer.observe(target, { childList: true, subtree: true });
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      observer.disconnect();
    };
  }, [contentSelector, scrollRef]);

  // ── Scroll spy + progress — tracks the scoped scrollable div ─────────────
  useEffect(() => {
    if (!headings.length) return;
    const container = scrollRef.current;
    if (!container) return;

    const onScroll = () => {
      const containerTop = container.getBoundingClientRect().top;
      const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);

      // Last heading whose top has scrolled past the active line.
      let idx = 0;
      for (let i = 0; i < headings.length; i++) {
        const top = headings[i].element.getBoundingClientRect().top - containerTop;
        if (top <= 120) idx = i;
        else break;
      }

      // Short trailing sections can never scroll past the line (not enough
      // content below them), which would make the pill jump (e.g. 5 → 8).
      // When the LAST heading is still below the line, spread the stuck tail
      // across the final stretch of scroll so it steps through every section —
      // viewport-independent, so it behaves the same on all screen sizes.
      const lastTop =
        headings[headings.length - 1].element.getBoundingClientRect().top - containerTop;
      if (lastTop > 120) {
        const remaining = headings.length - 1 - idx;
        if (remaining > 0) {
          const zone = Math.min(container.clientHeight, maxScroll);
          const progressed = Math.min(
            1,
            Math.max(0, 1 - (maxScroll - container.scrollTop) / zone)
          );
          idx += Math.min(remaining, Math.round(progressed * remaining));
        }
      }

      setActiveId(headings[idx].id);
      setProgress(Math.min(100, Math.max(0, (container.scrollTop / maxScroll) * 100)));
    };

    container.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => container.removeEventListener('scroll', onScroll);
  }, [headings, scrollRef]);

  const activeHeading = headings.find((h) => h.id === activeId);
  const minLevel = useMemo(
    () => (headings.length ? Math.min(...headings.map((h) => h.level)) : 1),
    [headings]
  );

  // Don't render if no headings found
  if (headings.length === 0) return null;

  const scrollTo = (el: HTMLElement) => {
    const container = scrollRef.current;
    if (!container) return;
    const containerTop = container.getBoundingClientRect().top;
    const elTop = el.getBoundingClientRect().top - containerTop;
    const target = container.scrollTop + elTop - 72; // 72px breathing room below action bar
    container.scrollTo({ top: target, behavior: 'smooth' });
    setIsExpanded(false);
  };

  return (
    <>
      {/* Backdrop — closes panel on tap outside */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            key="toc-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={islandTransition}
            className="fixed inset-0 z-[998] bg-black/25 backdrop-blur-[3px]"
            onClick={() => setIsExpanded(false)}
          />
        )}
      </AnimatePresence>

      {/* Floating island */}
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 26, delay: 0.2 }}
        className={cn('fixed bottom-[28px] left-1/2 z-[999] -translate-x-1/2', className)}
      >
        <motion.div
          onClick={() => { if (!isExpanded) setIsExpanded(true); }}
          initial={false}
          animate={{
            width: isExpanded ? 320 : 264,
            height: isExpanded ? 'auto' : 48,
            borderRadius: isExpanded ? 24 : 28,
          }}
          transition={islandTransition}
          style={{
            cursor: isExpanded ? 'default' : 'pointer',
            maxHeight: isExpanded ? '70dvh' : 48,
            overflow: 'hidden',
          }}
          className="relative border border-border bg-card text-foreground shadow-[0px_8px_32px_0px_rgba(0,0,0,0.16),0px_2px_8px_0px_rgba(0,0,0,0.08)]"
        >
          {/* ── COLLAPSED PILL ───────────────────────────────────────── */}
          <motion.div
            initial={false}
            animate={{
              opacity: isExpanded ? 0 : 1,
              scale: isExpanded ? 0.94 : 1,
              filter: isExpanded ? 'blur(4px)' : 'blur(0px)',
            }}
            transition={{ ...islandTransition, delay: isExpanded ? 0 : 0.08 }}
            className={cn(
              'flex items-center gap-3 px-4',
              isExpanded ? 'hidden' : 'h-12'
            )}
          >
            {/* Active dot */}
            <div className="size-2 shrink-0 rounded-full bg-foreground" />

            {/* Current section label — animates on change */}
            <div className="relative flex h-full flex-1 items-center overflow-hidden text-left">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={activeId ?? 'empty'}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: islandEase }}
                  className="block w-full overflow-hidden text-ellipsis whitespace-nowrap text-sm font-medium text-foreground"
                >
                  {activeHeading?.text ?? 'Contents'}
                </motion.span>
              </AnimatePresence>
            </div>

            <ProgressRing percentage={progress} />
          </motion.div>

          {/* ── EXPANDED PANEL — static flow drives the auto height ─── */}
          <motion.div
            initial={false}
            animate={{
              opacity: isExpanded ? 1 : 0,
              scale: isExpanded ? 1 : 1.04,
            }}
            transition={{ ...islandTransition, delay: isExpanded ? 0.1 : 0 }}
            className={cn(
              'flex flex-col',
              !isExpanded && 'pointer-events-none'
            )}
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-4">
              <span className="text-[10px] font-semibold tracking-[0.09em] text-muted-foreground uppercase">
                Contents
              </span>
              <button
                type="button"
                aria-label="Close table of contents"
                onClick={(e) => { e.stopPropagation(); setIsExpanded(false); }}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Divider */}
            <div className="mx-5 h-px bg-border shrink-0" />

            {/* List — own max-h triggers overflow-y-auto for all sections */}
            <div className="max-h-[calc(70dvh-64px)] overflow-y-auto overscroll-contain px-2 py-2">
              <div className="flex flex-col gap-0.5">
                {headings.map((h) => {
                  const isActive = activeId === h.id;
                  const isHovered = hoveredId === h.id;
                  const indent = Math.max(0, h.level - minLevel);
                  const pl = indent * 12 + 12;

                  return (
                    <button
                      key={h.id}
                      type="button"
                      onMouseEnter={() => setHoveredId(h.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={(e) => { e.stopPropagation(); scrollTo(h.element); }}
                      style={{ paddingLeft: `${pl}px` }}
                      className={cn(
                        'group flex w-full shrink-0 cursor-pointer items-center rounded-[10px] py-2 pr-3 text-left text-sm transition-all duration-200',
                        isActive
                          ? 'bg-muted font-medium text-foreground'
                          : isHovered
                          ? 'bg-muted/60 text-foreground'
                          : 'bg-transparent text-muted-foreground'
                      )}
                    >
                      <span className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap transition-transform duration-200 group-hover:translate-x-0.5">
                        {h.text}
                      </span>

                      {/* Active indicator dot */}
                      <motion.div
                        initial={false}
                        animate={{ scale: isActive ? 1 : 0, opacity: isActive ? 1 : 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="ml-2 size-1.5 shrink-0 rounded-full bg-foreground"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </>
  );
}
