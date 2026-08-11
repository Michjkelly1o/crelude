'use client';

/**
 * Templates infinite canvas — godly-style 2D pannable surface.
 *
 * Drag anywhere to pan. Cards extend infinitely via hash-based duplication of
 * the finite pool, with virtualization so only the visible cells mount.
 *
 * KEY: we DEFER `setPointerCapture` until the pointer actually travels past a
 * small drag threshold. Capturing on `pointerdown` swallows the subsequent
 * `click` event so card links never fire — exactly the "I can't click a card"
 * symptom. With deferred capture, a tap (no motion) flows through to the
 * card's `<a>` link, and a real drag still pans smoothly.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { cn } from '@/lib/utils';
import type { Template } from '@/lib/templates/types';

interface TemplatesCanvasProps {
  pool: Template[];
  isSaved: (id: string) => boolean;
  onToggleSave: (id: string) => void;
  /** Fired when a real drag (past the threshold) starts/ends. Pages use it to
   *  freeze the sidebar hover-expand so it doesn't jiggle during a pan. */
  onDragStateChange?: (dragging: boolean) => void;
}

// Cell geometry. Cards keep a 4:5 aspect ratio.
const CARD_W = 240;
const CARD_H = 300;

/** Pointer travel (px) before we promote a press into a real drag. Below this
 *  threshold the press flows through as a normal click on the card. */
const DRAG_START_THRESHOLD = 5;

/** Responsive gap between cards on the canvas. */
function gapFor(width: number): number {
  if (width >= 1024) return 48; // desktop
  if (width >= 640) return 32; // tablet
  return 24; // mobile
}

export function TemplatesCanvas({
  pool,
  isSaved,
  onToggleSave,
  onDragStateChange,
}: TemplatesCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // `virtOffset` (React state) drives virtualization recompute. We update it
  // only when the offset crosses ~half a cell so virtualization rebuilds at
  // most once per cell, not 60 times/second.
  //
  // `offsetRef` (mutable ref) holds the true, current pan offset and is
  // updated on every pointermove/wheel tick. The inner div's `transform` is
  // set imperatively from offsetRef — React NEVER reconciles the transform
  // string during a pan. Without this split, panning was rebuilding the
  // entire cell tree at 60Hz and the page felt laggy. See also: TemplateCard
  // is wrapped in React.memo with a stable `onToggleSave` callback so cards
  // that didn't change props skip re-render too.
  const [virtOffset, setVirtOffset] = useState({ x: 0, y: 0 });
  const offsetRef = useRef({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Imperative ref — avoids per-move re-renders + keeps drag bookkeeping out
  // of the React tree so a click after a tiny press still flows through.
  const dragRef = useRef({
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    /** Once true we've promoted the press into a drag (pointer captured). */
    capturing: false,
  });

  // Track the container size for virtualization viewport math + gap breakpoint.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setSize({ w: rect.width, h: rect.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gap = gapFor(size.w);
  const stepX = CARD_W + gap;
  const stepY = CARD_H + gap;

  /** Imperatively translate the inner pannable layer + decide whether the
   *  virtualization grid needs to recompute. Called on every pan tick. */
  const applyOffset = useCallback(
    (nextX: number, nextY: number) => {
      offsetRef.current = { x: nextX, y: nextY };
      const el = innerRef.current;
      if (el) {
        el.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
      }
      // Recompute the visible cell set only when the offset has drifted at
      // least half a cell from the last virtOffset — fewer setState calls,
      // fewer reconciliations, same on-screen result (virtualization
      // padding is 200px so half a cell of staleness is well inside the
      // safety margin).
      const dvx = Math.abs(nextX - virtOffset.x);
      const dvy = Math.abs(nextY - virtOffset.y);
      if (dvx >= stepX / 2 || dvy >= stepY / 2) {
        setVirtOffset({ x: nextX, y: nextY });
      }
    },
    [virtOffset.x, virtOffset.y, stepX, stepY],
  );

  /**
   * Wheel pan attached as a NATIVE event listener with `{ passive: false }`.
   * React's `onWheel` handler is passive by default, so `preventDefault()`
   * inside it is silently dropped — which lets the browser's swipe-to-go-back
   * gesture fire on trackpads. A native non-passive listener is the only way
   * to actually block it. Uses `applyOffset` to keep the same ref-based +
   * boundary-throttled pattern as pointer drags.
   */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      applyOffset(offsetRef.current.x - e.deltaX, offsetRef.current.y - e.deltaY);
    };
    el.addEventListener('wheel', onWheelNative, { passive: false });
    return () => el.removeEventListener('wheel', onWheelNative);
  }, [applyOffset]);

  // Re-sync the imperative transform after any React-driven re-render of
  // the inner div. virtOffset updates rebuild the JSX, but transform lives
  // OUTSIDE the JSX `style` so React won't stomp it — this layout effect is
  // the belt to that suspenders, ensuring offsetRef is always what's on
  // screen even if a new mount happens.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (el) {
      el.style.transform = `translate3d(${offsetRef.current.x}px, ${offsetRef.current.y}px, 0)`;
    }
  });

  // ── Pointer handlers ─────────────────────────────────────────────────────
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    // Let interactive children (links, buttons inside cards) handle their own
    // pointer events — we only intercept presses on the canvas background.
    const target = e.target as Element;
    if (target.closest('a, button')) return;

    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      // Read from the imperative ref — it's the source of truth for the
      // current pan offset (virtOffset state may be up to half a cell stale).
      startOffsetX: offsetRef.current.x,
      startOffsetY: offsetRef.current.y,
      capturing: false,
    };
    // Notify the parent IMMEDIATELY so the sidebar can freeze its hover-expand
    // before the cursor has a chance to cross into it (no race window).
    onDragStateChange?.(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;

    if (!d.capturing) {
      if (Math.hypot(dx, dy) < DRAG_START_THRESHOLD) return;
      // Threshold crossed — promote to a real drag (pointer capture so the
      // cursor can leave the canvas without dropping the drag).
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* Some browsers throw if the pointer is already captured — safe to skip. */
      }
      d.capturing = true;
      setIsDragging(true);
    }
    applyOffset(d.startOffsetX + dx, d.startOffsetY + dy);
  }

  function endDrag(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (d.pointerId !== e.pointerId) return;
    if (d.capturing) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore — capture may already have been released */
      }
      setIsDragging(false);
      // Sync virtOffset to the FINAL ref value so subsequent renders (e.g.,
      // sidebar hover-expand re-enables) don't see stale half-cell drift.
      setVirtOffset({ x: offsetRef.current.x, y: offsetRef.current.y });
    }
    // Always release the sidebar lock on press-end (tap or drag).
    onDragStateChange?.(false);
    d.pointerId = -1;
    d.capturing = false;
  }


  // ── Virtualization: only mount cells visible in the viewport ─────────────
  // Driven by `virtOffset` (boundary-throttled state), NOT by `offsetRef`
  // (per-frame ref). This is the load-bearing optimization: the cells list
  // rebuilds at most once per ~half-cell of pan, instead of every frame.
  const cells = useMemo(() => {
    if (pool.length === 0 || size.w === 0) return [];
    const padding = 200;
    const colMin = Math.floor((-virtOffset.x - padding) / stepX);
    const colMax = Math.ceil((-virtOffset.x + size.w + padding) / stepX);
    const rowMin = Math.floor((-virtOffset.y - padding) / stepY);
    const rowMax = Math.ceil((-virtOffset.y + size.h + padding) / stepY);

    const out: { col: number; row: number; template: Template }[] = [];
    for (let row = rowMin; row <= rowMax; row++) {
      for (let col = colMin; col <= colMax; col++) {
        // Prime-multiplier hash → pool index. Breaks visible stripes.
        const hash =
          ((col * 73 + row * 137 + col * row * 11) % pool.length + pool.length) % pool.length;
        out.push({ col, row, template: pool[hash] });
      }
    }
    return out;
  }, [pool, size.w, size.h, virtOffset.x, virtOffset.y, stepX, stepY]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative h-full w-full overflow-hidden select-none touch-none',
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        ref={innerRef}
        // NOTE: `transform` is INTENTIONALLY absent from this inline style.
        // It's set imperatively via `innerRef.current.style.transform` in
        // `applyOffset` (every pan tick) and synced after each render in the
        // useLayoutEffect above. Putting it here would let React stomp the
        // ref-driven value on every re-render — that's the whole reason
        // the pan was laggy before.
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          willChange: 'transform',
        }}
      >
        {cells.map(({ col, row, template }) => (
          <div
            key={`${col}:${row}`}
            style={{
              position: 'absolute',
              left: col * stepX,
              top: row * stepY,
              width: CARD_W,
              height: CARD_H,
            }}
          >
            {/* Pass the parent's stable `onToggleSave` reference + the
                template id; the card calls it internally. The old code
                wrapped this in an inline arrow which created a fresh
                function every render, defeating React.memo on the card. */}
            <TemplateCard
              template={template}
              isSaved={isSaved(template.template_id)}
              onToggleSave={onToggleSave}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
