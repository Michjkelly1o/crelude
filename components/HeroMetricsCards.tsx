'use client';

// HeroMetricsCards — uses the canonical MetricCard from ui/metric-card.tsx
import { normalizeHeroMetrics } from '@/lib/hero-metrics';
import { useMemo } from 'react';
import { Activity, CircleDollarSign, AlertTriangle } from 'lucide-react';
import { MetricCard } from '@/components/ui/metric-card';

/** Accepts current `HeroMetrics` or legacy saved shapes (e.g. `launch_cost` instead of `total_mvp_cost`). */
export function HeroMetricsCards({ metrics }: { metrics: unknown }) {
  const normalized = useMemo(() => normalizeHeroMetrics(metrics), [metrics]);
  if (!normalized) return null;
  const { complexity, total_mvp_cost, blind_spots } = normalized;

  return (
    <div className="not-prose my-2 grid grid-cols-1 gap-4 md:grid-cols-3">
      <MetricCard
        label="Complexity"
        value={String(complexity.value)}
        icon={Activity}
      />
      <MetricCard
        label="Total MVP Cost"
        value={String(total_mvp_cost.value)}
        icon={CircleDollarSign}
      />
      <MetricCard
        label="Blind Spots"
        value={String(blind_spots.value)}
        icon={AlertTriangle}
      />
    </div>
  );
}