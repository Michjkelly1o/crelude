'use client';

import { Card } from '@/components/ui/card';
import { normalizeHeroMetrics } from '@/lib/hero-metrics';
import { cn } from '@/lib/utils';
import React, { useMemo } from 'react';
import { Activity, CircleDollarSign, AlertTriangle } from 'lucide-react';

/** Accepts current `HeroMetrics` or legacy saved shapes (e.g. `launch_cost` instead of `total_mvp_cost`). */
export function HeroMetricsCards({ metrics }: { metrics: unknown }) {
  const normalized = useMemo(() => normalizeHeroMetrics(metrics), [metrics]);
  if (!normalized) return null;
  const { complexity, total_mvp_cost, blind_spots } = normalized;

  return (
    <div className="not-prose my-2 grid grid-cols-1 gap-4 md:grid-cols-3">
      <MetricCard
        title="COMPLEXITY"
        value={complexity.value}
        icon={Activity}
      />
      <MetricCard
        title="TOTAL MVP COST"
        value={total_mvp_cost.value}
        icon={CircleDollarSign}
      />
      <MetricCard
        title="BLIND SPOTS"
        value={blind_spots.value}
        icon={AlertTriangle}
      />
    </div>
  );
}

// --- METRIC CARD UI ---
function MetricCard({
  title,
  value,
  icon: Icon,
  className,
  ...props
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  className?: string;
}) {
  // useMemo ensures the random pattern doesn't flicker/re-render on state changes
  const p = useMemo(() => genRandomPattern(), []);

  return (
    <Card className={cn('relative overflow-hidden ring-0 p-4 shadow-md/3 bg-stone-50 dark:bg-stone-50/5 border-stone-200 dark:border-stone-800 border-1', className)} {...props}>
      {/* Background Grid Pattern */}
      <div className="pointer-events-none absolute top-0 left-1/2 -mt-2 -ml-20 h-full w-full [mask-image:linear-gradient(white,transparent)]">
        <div className="from-foreground/5 to-foreground/1 absolute inset-0 bg-gradient-to-r [mask-image:radial-gradient(farthest-side_at_top,white,transparent)] opacity-100">
          <GridPattern
            width={20}
            height={20}
            x="4"
            y="2"
            squares={p}
            className="fill-foreground/10 stroke-foreground/15 absolute inset-0 h-full w-full mix-blend-overlay"
          />
        </div>
      </div>
      
      {/* Icon & Content */}
      <Icon className="text-foreground bg-primary/8 rounded-sm p-1.5 size-8" strokeWidth={1.5} aria-hidden="true" />
      <h3 className="mt-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <p className="-mt-3 text-foreground text-xl font-semibold tracking-tight">
        {value}
      </p>
    </Card>
  );
}

// --- GRID PATTERN UTILS (From 21st.dev) ---
function GridPattern({
  width,
  height,
  x,
  y,
  squares,
  ...props
}: React.ComponentProps<'svg'> & { width: number; height: number; x: string; y: string; squares?: number[][] }) {
  const patternId = React.useId();

  return (
    <svg aria-hidden="true" {...props}>
      <defs>
        <pattern id={patternId} width={width} height={height} patternUnits="userSpaceOnUse" x={x} y={y}>
          <path d={`M.5 ${height}V.5H${width}`} fill="none" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${patternId})`} />
      {squares && (
        <svg x={x} y={y} className="overflow-visible">
          {squares.map(([xPos, yPos], index) => (
            <rect 
              strokeWidth="0" 
              key={index} 
              width={width + 1} 
              height={height + 1} 
              x={xPos * width} 
              y={yPos * height} 
            />
          ))}
        </svg>
      )}
    </svg>
  );
}

function genRandomPattern(length?: number): number[][] {
  const len = length ?? 5;
  return Array.from({ length: len }, () => [
    Math.floor(Math.random() * 4) + 7, // random x between 7 and 10
    Math.floor(Math.random() * 6) + 1, // random y between 1 and 6
  ]);
}