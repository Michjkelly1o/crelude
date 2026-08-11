/**
 * Deterministic Architecture Decision Records for templates.
 *
 * Templates are anonymous-viewable, instant, and free — so they can't use
 * the live `/api/architecture-decisions` route (which needs auth, a
 * persisted blueprint row to cache into, and costs generation quota).
 *
 * Instead, this helper COMPUTES the "Why this, not that?" alternatives
 * for every tool in a template's canonical stack using the SAME
 * deterministic catalog filter the API's cold path uses
 * (`filterAlternativesDeterministic`). No LLM, no network, no Supabase —
 * pure catalog lookup. It runs at build time inside the template detail
 * Server Component, so the result is baked into the prerendered HTML and
 * serves instantly to anonymous visitors.
 *
 * Difference vs the LLM path: the `tradeoff` line comes from the
 * alternative's catalog `bestFor` (what that tool is good for) rather
 * than an LLM-written head-to-head comparison. It's less editorialized
 * but factually grounded and always available.
 *
 * `server-only` because it reads full catalog rows (`bestFor`, `purpose`,
 * `documentation`) via `lookup-server` — same trust posture as the
 * pipeline assembly code.
 */
import 'server-only';

import { filterAlternativesDeterministic } from '@/lib/catalog/architecture-decisions';
import { getToolByIdFull } from '@/lib/catalog/lookup-server';
import { CATEGORY_LABELS } from '@/lib/catalog/types';
import { expandCanonicalStackEntries } from '@/lib/schemas/project-plan';
import type { CachedAlternative } from '@/lib/architecture-decisions/schemas';
import type { Template } from '@/lib/templates/types';
import type { WorkflowGraph } from '@/lib/types';

/**
 * The filter signature requires a WorkflowGraph, but the algorithm
 * currently ignores it (see the note in architecture-decisions.ts). An
 * empty graph satisfies the type without affecting the result.
 */
const EMPTY_GRAPH: WorkflowGraph = { nodes: [], edges: [] };

/**
 * How many alternatives to surface per tool. Mirrors the LLM path's
 * "pick 1-4" cap so the panel density feels the same whether the data
 * came from the catalog (templates) or the LLM (generated blueprints).
 */
const MAX_ALTERNATIVES_PER_TOOL = 4;

/**
 * Build a 20-120 char tradeoff line from the alternative's catalog copy.
 * Prefers `bestFor` (describes the ideal use case → reads as "pick this
 * when…"), falls back to `purpose`, and guarantees the zod length bounds
 * (`cachedAlternativeZod.tradeoff` is min 20 / max 120).
 */
function synthTradeoff(bestFor: string, purpose: string): string {
  const primary = (bestFor ?? '').trim();
  const fallback = (purpose ?? '').trim();
  let raw = primary.length >= 20 ? primary : fallback || primary;
  raw = raw.trim();

  if (raw.length === 0) {
    return 'A viable alternative in the same category.';
  }
  if (raw.length > 120) {
    return `${raw.slice(0, 117).trimEnd()}…`;
  }
  if (raw.length < 20) {
    // Pad short copy up to the 20-char floor without exceeding 120.
    return `${raw} — a viable alternative in this category.`.slice(0, 120);
  }
  return raw;
}

/**
 * Compute inline ADR data for a template, keyed by the incumbent tool id
 * (the tool a user clicks in the workflow diagram). The shape matches
 * `inlineArchDecisions` in ResultTabs — `Record<toolId, CachedAlternative[]>`.
 *
 * Tools with no viable alternatives (e.g. a category with a single
 * catalog entry) are simply omitted — clicking them shows nothing,
 * which is correct (there's genuinely no alternative to offer).
 */
export function buildTemplateArchDecisions(
  template: Template,
): Record<string, CachedAlternative[]> {
  const { catalogIds } = expandCanonicalStackEntries(template.meta.canonical_stack);
  const out: Record<string, CachedAlternative[]> = {};

  for (const toolId of catalogIds) {
    // Skip tools not in the catalog (custom / renamed) — the filter would
    // return `source: 'none'` anyway, but this avoids a wasted call.
    if (!getToolByIdFull(toolId)) continue;

    const { candidatePool } = filterAlternativesDeterministic({
      clickedToolId: toolId,
      canonicalStack: catalogIds,
      workflowGraph: EMPTY_GRAPH,
    });
    if (candidatePool.length === 0) continue;

    const alternatives: CachedAlternative[] = [];
    for (const altId of candidatePool.slice(0, MAX_ALTERNATIVES_PER_TOOL)) {
      const t = getToolByIdFull(altId);
      if (!t) continue;
      alternatives.push({
        tool_id: t.id,
        display_name: t.displayName,
        tradeoff: synthTradeoff(t.bestFor, t.purpose),
        docs_url: t.documentation && t.documentation.length > 0 ? t.documentation : null,
        category_label: CATEGORY_LABELS[t.category] ?? null,
        tier_badge: t.tierBadge ?? null,
      });
    }
    if (alternatives.length > 0) {
      out[toolId] = alternatives;
    }
  }

  return out;
}
