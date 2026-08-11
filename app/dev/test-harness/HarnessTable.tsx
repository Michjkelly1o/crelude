'use client';

/**
 * Test Harness — table client component.
 *
 * Renders the runs grid + handles the row-expand toggle, the manual
 * refresh button, filter chips, and the at-a-glance stats / model-
 * rollup panels. The server component (`page.tsx`) provides the
 * initial snapshot; `router.refresh()` re-runs the server component
 * to pick up any new JSONL lines since the page loaded.
 *
 * Layout phases (see TODO 2 in
 * `docs/TODO-Model-Routing-And-Test-Harness.md`):
 *
 *   - Phase 5 — grouped by blueprint. Runs sharing a `blueprintId`
 *     sit together as one logical block with totals; orphan runs
 *     (pipeline that errored before creating a blueprint) get their
 *     own section above the groups.
 *   - Phase 6 — analysis features added on top:
 *       • Total spend tally + run count in the toolbar
 *       • Avg + p95 over the last 10 (filtered) runs
 *       • Per-model rollup table (count · avg · p95 · avg cost · success%)
 *       • Quick filter chips: Errors only / Pipeline only / Last 1h
 *       • Tokens/sec column on every row
 *       • Anomaly highlight: amber tint when totalMs > 2× mean of its
 *         call-site bucket (catches the slow runs without hunting)
 *
 * All v1 deliberately small: one page, one table per group, manual
 * refresh, no charts. The compare-on-prompt grouping idea is parked
 * in the TODO doc for later — see "Open questions for later".
 */

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, ChevronRight, Plus, AlertTriangle } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { HarnessRecord, HarnessStatus } from '@/lib/test-harness/capture';

interface HarnessTableProps {
  initialRuns: HarnessRecord[];
}

const CALL_SITE_LABELS: Record<HarnessRecord['callSite'], string> = {
  pipeline: 'Pipeline',
  ai_prompt_pack: 'AI Prompts',
  architecture_decisions: 'ADR',
  db_schema: 'DB Schema',
  n8n_parent: 'n8n Parent',
  n8n_sub_workflow: 'n8n Sub',
};

const STATUS_STYLES: Record<HarnessStatus, string> = {
  success:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  error: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30',
  aborted:
    'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
  bouncer:
    'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/30',
};

// ─────────────────────────────────────────────────────────────────────
// Formatting helpers
// ─────────────────────────────────────────────────────────────────────

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatTokens(n: number | null | undefined): string {
  if (n == null) return '—';
  if (n < 1_000) return n.toString();
  if (n < 100_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${Math.round(n / 1_000)}k`;
}

function formatCost(usd: number | null | undefined): string {
  if (usd == null) return '—';
  if (usd === 0) return '$0';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

/**
 * Compact tokens/sec — "180/s" / "1.4k/s". Returns "—" when either
 * completion tokens or duration are missing (can't compute throughput).
 */
function formatTokenRate(rate: number | null): string {
  if (rate == null || !Number.isFinite(rate)) return '—';
  if (rate < 1000) return `${Math.round(rate)}/s`;
  return `${(rate / 1000).toFixed(1)}k/s`;
}

/** Throughput in completion tokens per wall-clock second. */
function tokensPerSecond(r: HarnessRecord): number | null {
  if (!r.completionTokens || !r.totalMs) return null;
  return r.completionTokens / (r.totalMs / 1000);
}

/**
 * P95 of an array. Empty input → 0. Picks the value at index
 * `floor(0.95 × (n-1))` of the sorted array — fine for small N.
 */
function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.floor(0.95 * (sorted.length - 1));
  return sorted[idx];
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function StepsBar({ steps }: { steps: HarnessRecord['steps'] }) {
  if (!steps) return <span className="text-muted-foreground">—</span>;
  const a = steps.a ?? 0;
  const b = steps.b ?? 0;
  const c = steps.c ?? 0;
  return (
    <div className="flex items-center gap-1 font-mono text-2xs">
      <span title={`Step A · ${a}ms`}>A {formatMs(a)}</span>
      <span className="text-muted-foreground">·</span>
      <span title={`Step B · ${b}ms`}>B {formatMs(b)}</span>
      <span className="text-muted-foreground">·</span>
      <span title={`Step C · ${c}ms`}>C {formatMs(c)}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Grouping
// ─────────────────────────────────────────────────────────────────────

interface GroupSummary {
  totalMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  costUsd: number | null;
  runCount: number;
  representativePrompt: string | null;
  latestTimestamp: string;
  nodeCount: number | null;
}

interface BlueprintGroup {
  blueprintId: string;
  rows: HarnessRecord[];
  summary: GroupSummary;
}

function sumOrNull(values: Array<number | null | undefined>): number | null {
  let any = false;
  let total = 0;
  for (const v of values) {
    if (v != null) {
      any = true;
      total += v;
    }
  }
  return any ? total : null;
}

function buildSummary(rows: HarnessRecord[]): GroupSummary {
  const pipeline = rows.find((r) => r.callSite === 'pipeline');
  const representativePrompt =
    pipeline?.promptPreview ??
    rows.find((r) => r.promptPreview)?.promptPreview ??
    null;

  let nodeCount: number | null = null;
  if (pipeline?.resultSummary) {
    const match = pipeline.resultSummary.match(/^(\d+)\s+nodes/);
    if (match) nodeCount = parseInt(match[1], 10);
  }

  const latestTimestamp = rows.reduce(
    (acc, r) => (r.timestamp > acc ? r.timestamp : acc),
    rows[0]?.timestamp ?? '',
  );

  return {
    totalMs: rows.reduce((acc, r) => acc + r.totalMs, 0),
    promptTokens: sumOrNull(rows.map((r) => r.promptTokens)),
    completionTokens: sumOrNull(rows.map((r) => r.completionTokens)),
    totalTokens: sumOrNull(rows.map((r) => r.totalTokens)),
    costUsd: sumOrNull(rows.map((r) => r.costUsd)),
    runCount: rows.length,
    representativePrompt,
    latestTimestamp,
    nodeCount,
  };
}

function partitionRuns(runs: HarnessRecord[]): {
  orphans: HarnessRecord[];
  groups: BlueprintGroup[];
} {
  const orphans: HarnessRecord[] = [];
  const byBlueprint = new Map<string, HarnessRecord[]>();

  for (const r of runs) {
    if (!r.blueprintId) {
      orphans.push(r);
      continue;
    }
    const existing = byBlueprint.get(r.blueprintId);
    if (existing) existing.push(r);
    else byBlueprint.set(r.blueprintId, [r]);
  }

  const groups: BlueprintGroup[] = [];
  for (const [blueprintId, groupRows] of byBlueprint) {
    groupRows.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    groups.push({
      blueprintId,
      rows: groupRows,
      summary: buildSummary(groupRows),
    });
  }
  groups.sort((a, b) =>
    b.summary.latestTimestamp.localeCompare(a.summary.latestTimestamp),
  );
  return { orphans, groups };
}

// ─────────────────────────────────────────────────────────────────────
// Filtering
// ─────────────────────────────────────────────────────────────────────

type FilterKey = 'errors-only' | 'pipeline-only' | 'last-1h';

interface FilterChip {
  key: FilterKey;
  label: string;
  title: string;
}

const FILTER_CHIPS: readonly FilterChip[] = [
  {
    key: 'errors-only',
    label: 'Errors only',
    title: 'Only runs with status = error or aborted',
  },
  {
    key: 'pipeline-only',
    label: 'Pipeline only',
    title: 'Hide feature calls; show pipeline rows',
  },
  {
    key: 'last-1h',
    label: 'Last 1h',
    title: 'Only runs from the past hour',
  },
];

function applyFilters(
  runs: HarnessRecord[],
  active: ReadonlySet<FilterKey>,
): HarnessRecord[] {
  if (active.size === 0) return runs;
  // `now` resolved at filter time (every render) so "Last 1h" stays
  // honest even if the user leaves the page open for hours — the
  // cutoff slides forward each render. Filter is cheap on ≤100 rows.
  const cutoff = Date.now() - 60 * 60 * 1000;
  return runs.filter((r) => {
    if (active.has('errors-only')) {
      if (r.status !== 'error' && r.status !== 'aborted') return false;
    }
    if (active.has('pipeline-only')) {
      if (r.callSite !== 'pipeline') return false;
    }
    if (active.has('last-1h')) {
      const t = new Date(r.timestamp).getTime();
      if (!Number.isFinite(t) || t < cutoff) return false;
    }
    return true;
  });
}

// ─────────────────────────────────────────────────────────────────────
// Aggregate stats + per-model rollup + anomaly threshold
// ─────────────────────────────────────────────────────────────────────

interface AggregateStats {
  runCount: number;
  totalCost: number | null;
  /** Last-10-runs (already newest-first) avg / p95 wall-clock. */
  last10AvgMs: number;
  last10P95Ms: number;
  last10Count: number;
}

function computeAggregate(runs: HarnessRecord[]): AggregateStats {
  const last10 = runs.slice(0, 10);
  const last10Ms = last10.map((r) => r.totalMs);
  const costs = runs
    .map((r) => r.costUsd)
    .filter((v): v is number => v != null);
  return {
    runCount: runs.length,
    totalCost: costs.length > 0 ? costs.reduce((a, b) => a + b, 0) : null,
    last10AvgMs: avg(last10Ms),
    last10P95Ms: p95(last10Ms),
    last10Count: last10.length,
  };
}

interface ModelStat {
  model: string;
  count: number;
  avgMs: number;
  p95Ms: number;
  avgCost: number | null;
  successRate: number;
}

function computeModelStats(runs: HarnessRecord[]): ModelStat[] {
  const buckets = new Map<string, HarnessRecord[]>();
  for (const r of runs) {
    const key = r.model ?? 'env default';
    const arr = buckets.get(key);
    if (arr) arr.push(r);
    else buckets.set(key, [r]);
  }
  const out: ModelStat[] = [];
  for (const [model, rows] of buckets) {
    const ms = rows.map((r) => r.totalMs);
    const costs = rows
      .map((r) => r.costUsd)
      .filter((v): v is number => v != null);
    out.push({
      model,
      count: rows.length,
      avgMs: avg(ms),
      p95Ms: p95(ms),
      avgCost: costs.length > 0 ? costs.reduce((a, b) => a + b, 0) / costs.length : null,
      successRate:
        rows.filter((r) => r.status === 'success').length / rows.length,
    });
  }
  // Most-used first — surfaces the model you're actually testing.
  out.sort((a, b) => b.count - a.count);
  return out;
}

/**
 * Mean wall-clock per call-site bucket. Used for the anomaly highlight
 * — comparing pipeline (~30s) and ADR (~5s) on the same threshold
 * would flag every pipeline as anomalous. Per-bucket means make the
 * "this run was slow for its kind" comparison fair.
 */
function computeCallSiteMeans(runs: HarnessRecord[]): Record<string, number> {
  const buckets: Record<string, number[]> = {};
  for (const r of runs) {
    if (!buckets[r.callSite]) buckets[r.callSite] = [];
    buckets[r.callSite].push(r.totalMs);
  }
  const means: Record<string, number> = {};
  for (const [cs, values] of Object.entries(buckets)) {
    means[cs] = avg(values);
  }
  return means;
}

function isAnomaly(
  r: HarnessRecord,
  means: Record<string, number>,
): boolean {
  const m = means[r.callSite];
  // Don't flag when there's only one sample (mean ≈ value, never > 2×).
  // Don't flag when totalMs is tiny (cache hits / no-op responses).
  if (!m || m === 0 || r.totalMs < 1000) return false;
  return r.totalMs > 2 * m;
}

// ─────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────

const ROW_KEY = (r: HarnessRecord): string =>
  `${r.timestamp}::${r.callSite}::${r.blueprintId ?? 'no-bp'}`;

export function HarnessTable({ initialRuns }: HarnessTableProps) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilters, setActiveFilters] = useState<ReadonlySet<FilterKey>>(
    new Set(),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 600);
  };

  const toggleFilter = (key: FilterKey) => {
    setActiveFilters((curr) => {
      const next = new Set(curr);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // `applyFilters` uses Date.now() internally; we deliberately leave
  // it out of useMemo's deps so "Last 1h" stays current as the page
  // stays open. Cost on ≤100 rows is microseconds per render.
  const filteredRuns = useMemo(
    () => applyFilters(initialRuns, activeFilters),
     
    [initialRuns, activeFilters],
  );

  const aggregate = computeAggregate(filteredRuns);
  const modelStats = computeModelStats(filteredRuns);
  const callSiteMeans = computeCallSiteMeans(filteredRuns);

  if (initialRuns.length === 0) {
    return <EmptyState onRefresh={handleRefresh} refreshing={refreshing} />;
  }

  const { orphans, groups } = partitionRuns(filteredRuns);

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar — count + total spend + refresh */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex flex-col gap-0.5">
          <p className="text-xs text-muted-foreground font-mono">
            {aggregate.runCount}{' '}
            {aggregate.runCount === 1 ? 'run' : 'runs'} · {groups.length}{' '}
            {groups.length === 1 ? 'blueprint' : 'blueprints'}
            {orphans.length > 0 ? ` · ${orphans.length} orphan` : ''} ·{' '}
            <span className="text-foreground">
              {formatCost(aggregate.totalCost)} total
            </span>
          </p>
          {aggregate.last10Count > 0 && (
            <p className="text-2xs text-muted-foreground/80 font-mono">
              Last {aggregate.last10Count}: avg {formatMs(aggregate.last10AvgMs)}{' '}
              · p95 {formatMs(aggregate.last10P95Ms)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-secondary hover:bg-muted transition-colors"
        >
          <RefreshCw
            className={cn('size-3.5', refreshing && 'animate-spin')}
            aria-hidden
          />
          Refresh
        </button>
      </div>

      {/* Filter chips */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-2xs font-mono uppercase tracking-wider text-muted-foreground">
          Filter:
        </span>
        {FILTER_CHIPS.map((chip) => {
          const active = activeFilters.has(chip.key);
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => toggleFilter(chip.key)}
              title={chip.title}
              className={cn(
                'inline-flex items-center text-2xs font-mono px-2 py-1 rounded-md border transition-colors',
                active
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-transparent text-muted-foreground border-border hover:bg-secondary hover:text-foreground',
              )}
            >
              {chip.label}
            </button>
          );
        })}
        {activeFilters.size > 0 && (
          <button
            type="button"
            onClick={() => setActiveFilters(new Set())}
            className="text-2xs font-mono text-muted-foreground hover:text-foreground transition-colors px-1"
          >
            clear
          </button>
        )}
      </div>

      {/* Per-model rollup */}
      {modelStats.length > 0 && (
        <ModelRollup stats={modelStats} />
      )}

      {/* Orphan runs (pipeline that errored before creating a blueprint) */}
      {orphans.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Orphan runs
            </h2>
            <p className="text-2xs text-muted-foreground/70">
              pipelines that didn&rsquo;t produce a blueprint id
            </p>
          </div>
          <RunsTable
            rows={orphans}
            callSiteMeans={callSiteMeans}
            expanded={expanded}
            onToggle={(key) =>
              setExpanded((curr) => (curr === key ? null : key))
            }
          />
        </section>
      )}

      {/* Blueprint groups */}
      {groups.map((g) => (
        <GroupCard
          key={g.blueprintId}
          group={g}
          callSiteMeans={callSiteMeans}
          expanded={expanded}
          onToggle={(key) =>
            setExpanded((curr) => (curr === key ? null : key))
          }
        />
      ))}

      {/* Empty filtered state */}
      {orphans.length === 0 && groups.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-center border border-dashed border-border rounded-xl">
          <p className="text-sm text-muted-foreground">
            No runs match the current filters.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilters(new Set())}
            className="text-xs text-foreground hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function EmptyState({
  onRefresh,
  refreshing,
}: {
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center border border-dashed border-border rounded-xl">
      <p className="text-sm text-muted-foreground">No runs captured yet.</p>
      <p className="text-xs text-muted-foreground/70 max-w-md">
        Generate a blueprint or click any feature (AI Prompts, DB Schema, ADR,
        n8n Scaffold) to create the first row. The capture writes to{' '}
        <code className="text-2xs bg-secondary px-1 py-0.5 rounded">
          .test-runs/&lt;today&gt;.jsonl
        </code>{' '}
        and this page reads it back.
      </p>
      <button
        type="button"
        onClick={onRefresh}
        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-secondary hover:bg-muted transition-colors"
      >
        <RefreshCw
          className={cn('size-3.5', refreshing && 'animate-spin')}
          aria-hidden
        />
        Refresh
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Per-model rollup
// ─────────────────────────────────────────────────────────────────────

function ModelRollup({ stats }: { stats: ModelStat[] }) {
  return (
    <section className="border border-border rounded-xl overflow-hidden bg-background">
      <header className="px-4 py-2 bg-secondary/40 border-b border-border">
        <p className="text-2xs font-mono uppercase tracking-wider text-muted-foreground">
          Per-model rollup
        </p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-2xs font-medium text-muted-foreground">
            <tr>
              <th className="text-left px-3 py-1.5">Model</th>
              <th className="text-right px-3 py-1.5 w-20">Runs</th>
              <th className="text-right px-3 py-1.5 w-20">Avg</th>
              <th className="text-right px-3 py-1.5 w-20">p95</th>
              <th className="text-right px-3 py-1.5 w-24">Avg cost</th>
              <th className="text-right px-3 py-1.5 w-20">Success</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.model} className="border-t border-border">
                <td className="px-3 py-1.5 text-xs font-mono">{s.model}</td>
                <td className="px-3 py-1.5 text-xs font-mono text-right">
                  {s.count}
                </td>
                <td className="px-3 py-1.5 text-xs font-mono text-right">
                  {formatMs(s.avgMs)}
                </td>
                <td className="px-3 py-1.5 text-xs font-mono text-right text-muted-foreground">
                  {formatMs(s.p95Ms)}
                </td>
                <td className="px-3 py-1.5 text-xs font-mono text-right">
                  {formatCost(s.avgCost)}
                </td>
                <td className="px-3 py-1.5 text-xs font-mono text-right">
                  <span
                    className={cn(
                      s.successRate === 1
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : s.successRate >= 0.8
                          ? 'text-foreground'
                          : 'text-rose-600 dark:text-rose-400',
                    )}
                  >
                    {Math.round(s.successRate * 100)}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Group card — header strip + nested runs table
// ─────────────────────────────────────────────────────────────────────

function GroupCard({
  group,
  callSiteMeans,
  expanded,
  onToggle,
}: {
  group: BlueprintGroup;
  callSiteMeans: Record<string, number>;
  expanded: string | null;
  onToggle: (key: string) => void;
}) {
  const { summary } = group;
  return (
    <section className="border border-border rounded-xl overflow-hidden bg-background">
      <header className="flex flex-col gap-2 px-4 py-3 bg-secondary/40 border-b border-border">
        <div className="flex items-baseline gap-3 flex-wrap">
          <span className="text-2xs font-mono uppercase tracking-wider text-muted-foreground shrink-0">
            Blueprint
          </span>
          <code className="text-2xs font-mono text-muted-foreground/80 truncate max-w-[280px]">
            {group.blueprintId}
          </code>
          {summary.nodeCount != null && (
            <span className="text-2xs font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              {summary.nodeCount} nodes
            </span>
          )}
        </div>
        <p className="text-sm text-foreground leading-snug">
          {summary.representativePrompt ?? (
            <span className="text-muted-foreground italic">no prompt</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs font-mono text-muted-foreground">
          <span title="Total wall-clock across pipeline + every feature call in this blueprint">
            ⏱ {formatMs(summary.totalMs)} total
          </span>
          <span title="Sum of prompt + completion tokens across the group">
            🔤 {formatTokens(summary.totalTokens)} tokens
          </span>
          <span title="Estimated USD cost (see lib/test-harness/pricing.ts)">
            💰 {formatCost(summary.costUsd)}
          </span>
          <span>
            <Plus className="inline size-3 -mt-0.5" aria-hidden /> {summary.runCount}{' '}
            {summary.runCount === 1 ? 'call' : 'calls'}
          </span>
        </div>
      </header>

      <RunsTable
        rows={group.rows}
        callSiteMeans={callSiteMeans}
        expanded={expanded}
        onToggle={onToggle}
      />
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Reusable runs table (used for orphan rows AND each group's runs)
// ─────────────────────────────────────────────────────────────────────

function RunsTable({
  rows,
  callSiteMeans,
  expanded,
  onToggle,
}: {
  rows: HarnessRecord[];
  callSiteMeans: Record<string, number>;
  expanded: string | null;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-secondary/30 text-xs font-medium text-muted-foreground">
          <tr>
            <th className="text-left px-3 py-2 w-6"></th>
            <th className="text-left px-3 py-2 w-28">When</th>
            <th className="text-left px-3 py-2 w-28">Feature</th>
            <th className="text-left px-3 py-2 w-24">Status</th>
            <th className="text-left px-3 py-2 w-20">Total</th>
            <th className="text-left px-3 py-2 w-44">Pipeline steps</th>
            <th className="text-left px-3 py-2 w-28">Tokens · Cost</th>
            <th className="text-left px-3 py-2 w-20">Tok/s</th>
            <th className="text-left px-3 py-2 w-40">Model · Effort</th>
            <th className="text-left px-3 py-2">Prompt / Result</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const key = ROW_KEY(r);
            const anomaly = isAnomaly(r, callSiteMeans);
            return (
              <RowGroup
                key={key}
                record={r}
                isOpen={expanded === key}
                onToggle={() => onToggle(key)}
                anomaly={anomaly}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RowGroup({
  record,
  isOpen,
  onToggle,
  anomaly,
}: {
  record: HarnessRecord;
  isOpen: boolean;
  onToggle: () => void;
  anomaly: boolean;
}) {
  const rate = tokensPerSecond(record);
  return (
    <>
      <tr
        onClick={onToggle}
        className={cn(
          'border-t border-border cursor-pointer transition-colors',
          // Anomaly tint sits on top of the hover/open shading. Subtle
          // enough to scan past, distinct enough to flag the slow run.
          anomaly && 'bg-amber-500/5',
          'hover:bg-secondary/30',
          isOpen && 'bg-secondary/40',
        )}
      >
        <td className="px-3 py-2 align-top">
          <ChevronRight
            className={cn(
              'size-3.5 text-muted-foreground transition-transform',
              isOpen && 'rotate-90',
            )}
            aria-hidden
          />
        </td>
        <td className="px-3 py-2 align-top text-xs font-mono text-muted-foreground">
          {formatTimestamp(record.timestamp)}
        </td>
        <td className="px-3 py-2 align-top text-xs font-medium">
          {CALL_SITE_LABELS[record.callSite]}
        </td>
        <td className="px-3 py-2 align-top">
          <span
            className={cn(
              'inline-block text-2xs font-mono px-1.5 py-0.5 rounded border',
              STATUS_STYLES[record.status],
            )}
          >
            {record.status}
          </span>
        </td>
        <td className="px-3 py-2 align-top text-xs font-mono">
          <div className="flex items-center gap-1.5">
            {anomaly && (
              <AlertTriangle
                className="size-3 text-amber-600 dark:text-amber-400 shrink-0"
                aria-label="Anomaly: more than 2× the mean for this feature"
              />
            )}
            <span>{formatMs(record.totalMs)}</span>
          </div>
        </td>
        <td className="px-3 py-2 align-top">
          <StepsBar steps={record.steps} />
        </td>
        <td className="px-3 py-2 align-top text-2xs font-mono text-muted-foreground">
          <div>{formatTokens(record.totalTokens)}</div>
          <div className="opacity-70">{formatCost(record.costUsd)}</div>
        </td>
        <td className="px-3 py-2 align-top text-2xs font-mono text-muted-foreground">
          {formatTokenRate(rate)}
        </td>
        <td className="px-3 py-2 align-top text-2xs font-mono text-muted-foreground">
          <div className="truncate max-w-[180px]">
            {record.model ?? 'env default'}
          </div>
          {record.effort && (
            <div className="opacity-70">effort: {record.effort}</div>
          )}
        </td>
        <td className="px-3 py-2 align-top text-xs">
          {record.status === 'success' ? (
            <span className="text-foreground/80">
              {record.resultSummary ?? 'ok'}
            </span>
          ) : (
            <span className="text-muted-foreground truncate block max-w-[420px]">
              {record.promptPreview ?? record.errorMessage ?? '—'}
            </span>
          )}
        </td>
      </tr>
      {isOpen && (
        <tr className="border-t border-border bg-secondary/20">
          <td colSpan={10} className="px-3 py-3">
            <div className="flex flex-col gap-2">
              {record.promptPreview && (
                <div>
                  <p className="text-2xs font-mono uppercase tracking-wider text-muted-foreground mb-1">
                    Prompt preview
                  </p>
                  <p className="text-xs whitespace-pre-wrap leading-relaxed">
                    {record.promptPreview}
                  </p>
                </div>
              )}
              {record.errorMessage && (
                <div>
                  <p className="text-2xs font-mono uppercase tracking-wider text-rose-500/80 mb-1">
                    Error
                  </p>
                  <p className="text-xs font-mono text-rose-600 dark:text-rose-400 whitespace-pre-wrap">
                    {record.errorMessage}
                  </p>
                </div>
              )}
              <details className="text-2xs">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground transition-colors">
                  Raw record (JSON)
                </summary>
                <pre className="mt-2 p-2 bg-background border border-border rounded font-mono text-2xs overflow-x-auto">
                  {JSON.stringify(record, null, 2)}
                </pre>
              </details>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
