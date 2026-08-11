'use client';

// HeroMetricsCards — uses the canonical MetricCard from ui/metric-card.tsx
import { normalizeHeroMetrics } from '@/lib/hero-metrics';
import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { Activity, CircleDollarSign, AlertTriangle } from 'lucide-react';
import { MetricCard } from '@/components/ui/metric-card';

/** Accepts current `HeroMetrics` or legacy saved shapes (e.g. `launch_cost` instead of `total_mvp_cost`). */
export function HeroMetricsCards({ metrics }: { metrics: unknown }) {
  const normalized = useMemo(() => normalizeHeroMetrics(metrics), [metrics]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true); // assume more content on first render

  const updateFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setShowLeft(el.scrollLeft > 0);
    setShowRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 1);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateFades(); // initial check
    el.addEventListener('scroll', updateFades, { passive: true });
    return () => el.removeEventListener('scroll', updateFades);
  }, [updateFades]);

  if (!normalized) return null;
  const { complexity, total_mvp_cost, blind_spots } = normalized;

  return (
    <div className="not-prose my-2">
      {/* < 612px: horizontal scroll row */}
      <div className="relative min-[612px]:hidden">
        {/* Left fade — only visible after scrolling starts */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 transition-opacity duration-200"
          style={{
            opacity: showLeft ? 1 : 0,
            background: 'linear-gradient(to right, var(--background), transparent)',
          }}
        />
        {/* Right fade — visible until scroll reaches the end */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 transition-opacity duration-200"
          style={{
            opacity: showRight ? 1 : 0,
            background: 'linear-gradient(to left, var(--background), transparent)',
          }}
        />
        <div ref={scrollRef} className="flex gap-3 overflow-x-auto scrollbar-hide pb-1">
          <MetricCard label="Complexity" value={String(complexity.value)} icon={Activity} className="w-[180px] shrink-0" />
          <MetricCard label="Total MVP Cost" value={String(total_mvp_cost.value)} icon={CircleDollarSign} className="w-[180px] shrink-0" />
          <MetricCard label="Blind Spots" value={String(blind_spots.value)} icon={AlertTriangle} className="w-[180px] shrink-0" />
        </div>
      </div>
      {/* 612px+: 3-col grid filling width */}
      <div className="hidden min-[612px]:grid grid-cols-3 gap-4">
        <MetricCard label="Complexity" value={String(complexity.value)} icon={Activity} />
        <MetricCard label="Total MVP Cost" value={String(total_mvp_cost.value)} icon={CircleDollarSign} />
        <MetricCard label="Blind Spots" value={String(blind_spots.value)} icon={AlertTriangle} />
      </div>
    </div>
  );
}