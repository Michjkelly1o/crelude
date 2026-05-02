import type { HeroMetrics } from '@/lib/types';

/** Stored blueprints may use an older `launch_cost` shape instead of `total_mvp_cost`. */
type LooseHeroMetrics = Partial<HeroMetrics> & {
  launch_cost?: { label?: string; value?: string; band?: number };
  blind_spots?: { label?: string; value?: string; count?: number };
};

function isComplexityValue(v: unknown): v is 'Low' | 'Medium' | 'High' {
  return v === 'Low' || v === 'Medium' || v === 'High';
}

/**
 * Coerces API/localStorage hero_metrics into `HeroMetrics`, including legacy shapes.
 * Returns null if required data is missing.
 */
export function normalizeHeroMetrics(raw: unknown): HeroMetrics | null {
  if (raw === null || raw === undefined || typeof raw !== 'object') return null;
  const m = raw as LooseHeroMetrics;

  const complexity = m.complexity;
  if (!complexity || typeof complexity !== 'object') return null;
  const cLabel = typeof complexity.label === 'string' ? complexity.label : 'Complexity';
  const cVal = complexity.value;
  if (!isComplexityValue(cVal)) return null;

  const costBlock = m.total_mvp_cost ?? m.launch_cost;
  if (!costBlock || typeof costBlock !== 'object') return null;
  const costLabel =
    typeof costBlock.label === 'string' ? costBlock.label : 'Total MVP Cost';
  const costValue =
    typeof costBlock.value === 'string' && costBlock.value.length > 0
      ? costBlock.value
      : '—';

  const blind = m.blind_spots;
  if (!blind || typeof blind !== 'object') return null;
  const bLabel = typeof blind.label === 'string' ? blind.label : 'Blind spots';
  let bValue: string;
  if (typeof blind.value === 'string' && blind.value.length > 0) {
    bValue = blind.value;
  } else if (typeof blind.count === 'number' && Number.isFinite(blind.count)) {
    bValue = String(blind.count);
  } else {
    return null;
  }

  return {
    complexity: { label: cLabel, value: cVal },
    total_mvp_cost: { label: costLabel, value: costValue },
    blind_spots: { label: bLabel, value: bValue },
  };
}
