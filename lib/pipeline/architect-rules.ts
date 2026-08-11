/**
 * Deterministic architect rules: capability-driven triggers, ranked candidates, typed events.
 *
 * SERVER-ONLY. Imports the FULL catalog so we can score on `tier`,
 * `ruleProfiles`, and `estimatedCost`. Reaches `lookup-server` rather
 * than `lookup` because the rules engine needs the heavy fields that
 * the slim client catalog deliberately omits.
 */
import { ALL_CATALOG_TOOLS, getToolByIdFull as getToolById } from '@/lib/catalog/lookup-server';
import type { CatalogToolFull as CatalogTool, ToolCategoryId } from '@/lib/catalog/types';
import type { ArchitectRuleEvent } from '@/lib/pipeline/rule-events';
import { legacyFlagsFromEvents } from '@/lib/pipeline/rule-events';
import {
  type CanonicalStackEntry,
  type StackCustomTool,
  isCatalogStackIdEntry,
} from '@/lib/schemas/project-plan';

export type RuleTrace = {
  ruleId:
    | 'redundancy'
    | 'baas_dedup'
    | 'missing_infrastructure'
    | 'compatibility'
    | 'cost_optimization'
    | 'final_normalization';
  triggered: boolean;
  beforeStack: string[];
  afterStack: string[];
  changes: string[];
  reason: string;
};

export type EvaluateArchitectRulesResult = {
  stack: CanonicalStackEntry[];
  flags: string[];
  events: ArchitectRuleEvent[];
  traces: RuleTrace[];
};

const BASELINE_MVP_MIN_COST = 0;

/** Per-category dedup would incorrectly drop complementary DB-layer tools (e.g. Mux + R2). */
const REDUNDANCY_CATEGORIES = new Set<ToolCategoryId>([
  'authentication',
  'frontend_and_hosting',
  'ui_dev_tools',
  'payments',
  'workflow_automation',
  'email_and_messaging',
  'analytics_and_monitoring',
  'cms_and_content',
]);

const PROFILE_PRIORITY: Record<string, number> = {
  mvp_friendly: 110,
  rapid_prototyping: 100,
  cost_optimized: 95,
  performance_critical: 80,
  saas_focused: 70,
  enterprise_ready: 50,
  requires_dev_ops: 25,
};

const DEPENDENCY_RULES = [
  {
    id: 'media_needs_object_storage',
    triggerAnyCapabilities: ['media-processing', 'video-hosting'] as const,
    requiredAnyCapabilities: ['object-storage'] as const,
    fallbackToolId: 'cloudflare-r2',
    reasonCode: 'media_object_storage',
    template: 'Added {tool} for durable object storage alongside media processing and delivery.',
  },
  {
    id: 'auth_self_hosted_needs_db',
    triggerAnyCapabilities: ['auth-self-hosted'] as const,
    requiredAnyCapabilities: ['sql-db', 'nosql-db', 'baas'] as const,
    fallbackToolId: 'supabase',
    reasonCode: 'auth_self_hosted_db',
    template: 'Added {tool} so self-hosted auth has a database session and credential store.',
  },
  {
    id: 'payments_need_transactional_email',
    triggerAnyCapabilities: ['payment-gateway'] as const,
    requiredAnyCapabilities: ['transactional-email'] as const,
    fallbackToolId: 'resend',
    reasonCode: 'payment_tx_email',
    template: 'Added {tool} for transactional email (receipts and payment lifecycle messages).',
  },
] as const;

const CONFLICT_RULES = [
  {
    category: 'database_and_backend' as const,
    lhsCapability: 'sql-db',
    rhsCapability: 'nosql-db',
    strongIntentRegex: /\b(polyglot|hybrid\s+db|both\s+sql\s+and\s+nosql|dual\s+database)\b/i,
    reasonCode: 'sql_nosql_conflict',
  },
] as const;

const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-');
const displayName = (id: string) => getToolById(id)?.displayName ?? id;
const caps = (tool: CatalogTool) => (tool.capabilities ?? []).map(normalize);
const profiles = (tool: CatalogTool) => (tool.ruleProfiles ?? []).map(normalize);

function ecosystemBoost(tool: CatalogTool, stackIdsNow: string[]): number {
  let b = 0;
  for (const sid of stackIdsNow) {
    if (sid === tool.id) continue;
    const o = getToolById(sid);
    if (!o) continue;
    if (o.category === tool.category) b += 40;
    if (/cloudflare/i.test(sid) && /cloudflare/i.test(tool.id)) b += 70;
    if (/supabase/i.test(sid) && tool.id === 'supabase') b += 50;
  }
  return b;
}

function scoreTool(
  tool: CatalogTool,
  requestedIds: Set<string>,
  originalOrder: Map<string, number>
): number {
  let s = 0;
  if (requestedIds.has(tool.id)) s += 10_000;
  const ord = originalOrder.get(tool.id);
  if (ord !== undefined) s += Math.max(0, 200 - ord * 3);
  for (const p of profiles(tool)) {
    s += PROFILE_PRIORITY[p] ?? 0;
  }
  if (tool.tier === 'core') s += 200;
  s += Math.max(0, 120 - tool.estimatedCost.min * 4 - tool.estimatedCost.middle / 4);
  return s;
}

function pickRankedForCapabilities(
  requiredAnyCaps: readonly string[],
  excludeIds: Set<string>,
  requestedIds: Set<string>,
  originalOrder: Map<string, number>,
  stackIdsNow: string[]
): { winner: string; ranked: string[] } {
  const need = new Set(requiredAnyCaps.map((c) => normalize(c)));
  const candidates = ALL_CATALOG_TOOLS.filter((t) => {
    if (excludeIds.has(t.id)) return false;
    const cset = new Set(caps(t));
    return [...need].some((cap) => cset.has(cap));
  });
  const scored = candidates
    .map((t) => ({
      id: t.id,
      s:
        scoreTool(t, requestedIds, originalOrder) +
        ecosystemBoost(t, stackIdsNow),
    }))
    .sort((a, b) => (b.s !== a.s ? b.s - a.s : a.id.localeCompare(b.id)));
  const ranked = scored.map((x) => x.id);
  const winner = ranked[0] ?? '';
  return { winner, ranked };
}

function splitCatalogEntries(entries: readonly CanonicalStackEntry[]): {
  catalogIds: string[];
  custom: StackCustomTool[];
} {
  const catalogIds: string[] = [];
  const custom: StackCustomTool[] = [];
  for (const e of entries) {
    if (isCatalogStackIdEntry(e)) catalogIds.push(e);
    else custom.push(e);
  }
  return { catalogIds, custom };
}

function capabilityUnion(
  ids: readonly string[],
  customs: readonly StackCustomTool[] = [],
): Set<string> {
  const u = new Set<string>();
  for (const id of ids) {
    const t = getToolById(id);
    if (!t) continue;
    for (const c of caps(t)) u.add(c);
  }
  // Phase 8.6 — fold custom-tool-declared capability tags into the same
  // union the catalog tools contribute to. Normalize via the same helper
  // so casing / spacing matches the catalog side; unknown tags are
  // harmlessly added (downstream rules just won't match them).
  for (const c of customs) {
    for (const tag of c.capabilities ?? []) u.add(normalize(tag));
  }
  return u;
}

function runRedundancy(
  working: string[],
  requestedIds: Set<string>,
  originalOrder: Map<string, number>,
  events: ArchitectRuleEvent[],
  traces: RuleTrace[]
): string[] {
  const byCat = new Map<ToolCategoryId, string[]>();
  for (const id of working) {
    const t = getToolById(id);
    if (!t || !REDUNDANCY_CATEGORIES.has(t.category)) continue;
    const arr = byCat.get(t.category) ?? [];
    arr.push(id);
    byCat.set(t.category, arr);
  }

  const toRemove = new Set<string>();
  for (const [cat, ids] of byCat) {
    if (ids.length <= 1) continue;
    const scored = [...ids].sort((a, b) => {
      const ta = getToolById(a);
      const tb = getToolById(b);
      if (!ta || !tb) return a.localeCompare(b);
      const sa = scoreTool(ta, requestedIds, originalOrder) + ecosystemBoost(ta, working);
      const sb = scoreTool(tb, requestedIds, originalOrder) + ecosystemBoost(tb, working);
      if (sa !== sb) return sb - sa;
      return a.localeCompare(b);
    });
    const keeper = scored[0]!;
    for (const id of scored.slice(1)) toRemove.add(id);
    const removed = scored.slice(1);
    events.push({
      type: 'deduplicated',
      trigger: `redundancy:${cat}`,
      beforeTools: [...ids],
      afterTools: [keeper],
      addedTools: [],
      removedTools: removed,
      reasonCode: 'category_dedup',
      reasonHuman: `Standardized on ${displayName(keeper)} for ${cat.replace(/_/g, ' ')}.`,
    });
  }

  const deduped = working.filter((id) => !toRemove.has(id));
  if (toRemove.size > 0) {
    traces.push({
      ruleId: 'redundancy',
      triggered: true,
      beforeStack: [...working],
      afterStack: deduped,
      changes: [...toRemove].map((r) => `removed:${r}`),
      reason: 'category_dedup',
    });
  }
  return deduped;
}

/**
 * Phase 7.9 — pair-wise BaaS dedup inside `database_and_backend`.
 *
 * Why this lives outside `runRedundancy`:
 *   - `runRedundancy` skips `database_and_backend` entirely so polyglot
 *     DB layers (Postgres + Redis, Mux + R2) survive intact.
 *   - But BaaS platforms (Supabase, Firebase, Appwrite) ARE redundant
 *     with each other — they each bundle DB + auth + storage + functions,
 *     and shipping two of them in one stack guarantees confusion.
 *
 * Implementation:
 *   - Collect every working tool that carries the `baas` capability.
 *   - If two or more land in the same stack, score them the same way
 *     `runRedundancy` does (mvp_friendly first, requested order as
 *     tiebreaker) and drop the losers.
 *   - Emit a single `deduplicated` event with `reasonCode: 'baas_dedup'`
 *     so the architect's note explains the swap.
 *
 * Complementary DB-layer tools (e.g. `redis` + `supabase`) are
 * untouched — only the `baas`-tagged subset is collapsed.
 */
function runBaasRedundancy(
  working: string[],
  requestedIds: Set<string>,
  originalOrder: Map<string, number>,
  events: ArchitectRuleEvent[],
  traces: RuleTrace[]
): string[] {
  const baasIds: string[] = [];
  for (const id of working) {
    const t = getToolById(id);
    if (!t) continue;
    if (t.category !== 'database_and_backend') continue;
    if (!caps(t).includes('baas')) continue;
    baasIds.push(id);
  }
  if (baasIds.length <= 1) return working;

  const scored = [...baasIds].sort((a, b) => {
    const ta = getToolById(a);
    const tb = getToolById(b);
    if (!ta || !tb) return a.localeCompare(b);
    const sa = scoreTool(ta, requestedIds, originalOrder) + ecosystemBoost(ta, working);
    const sb = scoreTool(tb, requestedIds, originalOrder) + ecosystemBoost(tb, working);
    if (sa !== sb) return sb - sa;
    return a.localeCompare(b);
  });
  const keeper = scored[0]!;
  const removed = scored.slice(1);
  const toRemove = new Set(removed);

  events.push({
    type: 'deduplicated',
    trigger: 'redundancy:baas',
    beforeTools: [...baasIds],
    afterTools: [keeper],
    addedTools: [],
    removedTools: removed,
    reasonCode: 'baas_dedup',
    reasonHuman:
      removed.length === 1
        ? `Kept ${displayName(keeper)} as the BaaS layer; ${displayName(removed[0])} would have overlapped on auth, DB, and storage.`
        : `Kept ${displayName(keeper)} as the BaaS layer; ${removed.map(displayName).join(', ')} would have overlapped on auth, DB, and storage.`,
  });

  const deduped = working.filter((id) => !toRemove.has(id));
  traces.push({
    ruleId: 'baas_dedup',
    triggered: true,
    beforeStack: [...working],
    afterStack: deduped,
    changes: [...toRemove].map((r) => `removed:${r}`),
    reason: 'baas_dedup',
  });
  return deduped;
}

function runInfrastructure(
  userWorking: string[],
  requestedIds: Set<string>,
  originalOrder: Map<string, number>,
  events: ArchitectRuleEvent[],
  traces: RuleTrace[],
  customs: readonly StackCustomTool[] = []
): string[] {
  const working = [...userWorking];
  for (const rule of DEPENDENCY_RULES) {
    // Phase 8.6 — fold custom-tool capabilities into the trigger check so
    // a custom payment processor (Outseta, Lemonsqueezy alt, etc.) still
    // triggers `payments_need_transactional_email`.
    const capUnion = capabilityUnion(working, customs);
    const trig = rule.triggerAnyCapabilities.some((c) => capUnion.has(normalize(c)));
    const satisfied = rule.requiredAnyCapabilities.some((c) => capUnion.has(normalize(c)));
    if (!trig || satisfied) continue;

    const exclude = new Set(working);
    const { winner, ranked } = pickRankedForCapabilities(
      rule.requiredAnyCapabilities,
      exclude,
      requestedIds,
      originalOrder,
      working
    );
    const fallback = getToolById(rule.fallbackToolId);
    const fallbackOk =
      !!fallback &&
      !working.includes(rule.fallbackToolId) &&
      rule.requiredAnyCapabilities.some((c) => caps(fallback).includes(normalize(c)));
    let addId = fallbackOk ? rule.fallbackToolId : winner;
    if (!addId || !getToolById(addId)) {
      addId = rule.fallbackToolId;
    }
    if (!getToolById(addId) || working.includes(addId)) continue;

    const before = [...working];
    working.push(addId);
    const human = rule.template.replace('{tool}', displayName(addId));
    events.push({
      type: 'infra_added',
      trigger: rule.id,
      beforeTools: before,
      afterTools: [...working],
      addedTools: [addId],
      removedTools: [],
      reasonCode: rule.reasonCode,
      reasonHuman: human,
      alternativesConsidered: ranked.filter((id) => id !== addId).slice(0, 5),
    });
    traces.push({
      ruleId: 'missing_infrastructure',
      triggered: true,
      beforeStack: before,
      afterStack: [...working],
      changes: [`added:${addId}`],
      reason: rule.id,
    });
    capUnion.clear();
    for (const c of capabilityUnion(working, customs)) capUnion.add(c);
  }
  return working;
}

function runCompatibility(
  userPrompt: string,
  working: string[],
  requestedIds: Set<string>,
  originalOrder: Map<string, number>,
  events: ArchitectRuleEvent[],
  traces: RuleTrace[],
  customs: readonly StackCustomTool[] = []
): string[] {
  for (const cr of CONFLICT_RULES) {
    const capUnion = capabilityUnion(working, customs);
    const lhs = normalize(cr.lhsCapability);
    const rhs = normalize(cr.rhsCapability);
    if (!capUnion.has(lhs) || !capUnion.has(rhs)) continue;
    if (cr.strongIntentRegex.test(userPrompt)) continue;

    const sqlIds = working.filter((id) => {
      const t = getToolById(id);
      return t && caps(t).includes(lhs);
    });
    const nosqlIds = working.filter((id) => {
      const t = getToolById(id);
      return t && caps(t).includes(rhs);
    });
    if (sqlIds.length === 0 || nosqlIds.length === 0) continue;

    let sqlScore = 0;
    for (const id of sqlIds) {
      const t = getToolById(id);
      if (t) sqlScore = Math.max(sqlScore, scoreTool(t, requestedIds, originalOrder) + ecosystemBoost(t, working));
    }
    let nosqlScore = 0;
    for (const id of nosqlIds) {
      const t = getToolById(id);
      if (t) nosqlScore = Math.max(nosqlScore, scoreTool(t, requestedIds, originalOrder) + ecosystemBoost(t, working));
    }

    const keepSql = sqlScore >= nosqlScore;
    const dropIds = keepSql ? nosqlIds : sqlIds;
    const keepIds = keepSql ? sqlIds : nosqlIds;
    const before = [...working];
    const next = working.filter((id) => !dropIds.includes(id));
    const droppedLabel = dropIds.map(displayName).join(', ');
    const keptLabel = keepIds.map(displayName).join(', ');
    events.push({
      type: 'compat_fix',
      trigger: cr.reasonCode,
      beforeTools: before,
      afterTools: next,
      addedTools: [],
      removedTools: dropIds,
      reasonCode: cr.reasonCode,
      reasonHuman: `Standardized on ${keptLabel} over ${droppedLabel} for a single primary data model in MVP scope.`,
    });
    traces.push({
      ruleId: 'compatibility',
      triggered: true,
      beforeStack: before,
      afterStack: next,
      changes: dropIds.map((d) => `removed:${d}`),
      reason: cr.reasonCode,
    });
    working = next;
  }
  return working;
}

/**
 * Audit § 2.8 — cost-optimization gate widened.
 *
 * Was: `personal` goal OR literal "MVP" word.
 * Now: also fires for explicit budget signals in the user prompt — the
 * audit cited "bootstrapped", "under $50/month", "tight budget",
 * "low-cost launch", "lean startup", "indie creator" as cases the
 * original regex missed. SaaS prompts with explicit cost constraints
 * now get the cost-swap rules instead of the premium baseline.
 *
 * Pattern notes:
 *   - `low.?cost` covers "low cost" and "low-cost".
 *   - `bootstrapp` covers "bootstrap", "bootstrapping", "bootstrapped".
 *   - `under .*\/?mo` covers "under $50/month", "under $20/mo", etc.
 *   - `tight.*budget` keeps the qualifier-tolerant phrasing.
 *   - The full regex is kept simple over clever — we want easy diffing
 *     when ops add a new term.
 */
export function leanCostScope(primaryGoal: string, userPrompt: string): boolean {
  const g = normalize(primaryGoal).replace(/-/g, '_');
  if (g === 'personal') return true;
  return /(\bmvp\b|\bbudget(ed)?\b|\bcheap(er|est)?\b|\blow.?cost\b|\bunder\b.*\$.*\/?mo|\bbootstrap(p(ed|ing))?\b|\btight.*budget\b|\blean\b.*\b(startup|launch|stack|app|build)\b|\baffordable\b|\bindie(\s+(?:creator|hacker|maker|dev|developer))?\b)/i.test(
    userPrompt,
  );
}

function runCostOptimization(
  primaryGoal: string,
  userPrompt: string,
  working: string[],
  requestedIds: Set<string>,
  originalOrder: Map<string, number>,
  events: ArchitectRuleEvent[],
  traces: RuleTrace[]
): string[] {
  if (!leanCostScope(primaryGoal, userPrompt)) return working;

  let next = [...working];
  for (let i = 0; i < next.length; i++) {
    const id = next[i]!;
    const t = getToolById(id);
    if (!t) continue;

    const pricey =
      t.estimatedCost.min > BASELINE_MVP_MIN_COST ||
      (t.tier === 'extended' && t.estimatedCost.middle >= 40 && t.category === 'authentication');

    if (!pricey && t.estimatedCost.min <= BASELINE_MVP_MIN_COST) continue;

    const tset = new Set(caps(t));
    const alts = ALL_CATALOG_TOOLS.filter((c) => {
      if (c.id === t.id || c.category !== t.category) return false;
      if (c.tier !== 'core') return false;
      if (c.estimatedCost.middle > t.estimatedCost.middle) return false;
      return [...tset].some((cap) => caps(c).includes(cap));
    });
    if (alts.length === 0) continue;

    const ranked = [...alts]
      .map((c) => ({
        id: c.id,
        s: scoreTool(c, requestedIds, originalOrder) + ecosystemBoost(c, next),
      }))
      .sort((a, b) => (b.s !== a.s ? b.s - a.s : a.id.localeCompare(b.id)));
    const replacement = ranked[0]?.id;
    if (!replacement) continue;

    const before = [...next];
    next = next.map((x) => (x === id ? replacement : x));
    if (before.join(',') === next.join(',')) continue;

    events.push({
      type: 'cost_swap',
      trigger: 'cost_optimization',
      beforeTools: before,
      afterTools: next,
      addedTools: [replacement],
      removedTools: [id],
      reasonCode: 'cost_swap',
      reasonHuman: `Swapped ${displayName(id)} for ${displayName(replacement)} to keep MVP costs predictable.`,
      alternativesConsidered: ranked.map((r) => r.id).filter((x) => x !== replacement).slice(0, 5),
    });
    traces.push({
      ruleId: 'cost_optimization',
      triggered: true,
      beforeStack: before,
      afterStack: next,
      changes: [`swap:${id}->${replacement}`],
      reason: 'cost_optimization',
    });
  }
  return next;
}

/** Final pass: collapse accidental duplicates (same id twice). */
function runFinalDedup(
  working: string[],
  events: ArchitectRuleEvent[],
  traces: RuleTrace[]
): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  const dupes: string[] = [];
  for (const id of working) {
    if (seen.has(id)) {
      dupes.push(id);
      continue;
    }
    seen.add(id);
    next.push(id);
  }
  if (dupes.length === 0) return working;
  events.push({
    type: 'deduplicated',
    trigger: 'final_normalization',
    beforeTools: [...working],
    afterTools: next,
    addedTools: [],
    removedTools: dupes,
    reasonCode: 'duplicate_ids',
    reasonHuman: 'Removed duplicate catalog entries.',
  });
  traces.push({
    ruleId: 'final_normalization',
    triggered: true,
    beforeStack: [...working],
    afterStack: next,
    changes: dupes.map((d) => `removed-dup:${d}`),
    reason: 'duplicate_ids',
  });
  return next;
}

function dropUnknownCatalogIds(
  catalogIds: string[],
  events: ArchitectRuleEvent[],
  traces: RuleTrace[]
): string[] {
  const next: string[] = [];
  const removed: string[] = [];
  for (const id of catalogIds) {
    if (getToolById(id)) next.push(id);
    else removed.push(id);
  }
  if (removed.length > 0) {
    events.push({
      type: 'unsupported_omitted',
      trigger: 'unknown_catalog_id',
      beforeTools: [...catalogIds],
      afterTools: next,
      addedTools: [],
      removedTools: removed,
      reasonCode: 'unknown_id',
      reasonHuman: `Omitted unknown or non-catalog tool ids: ${removed.join(', ')}.`,
    });
    traces.push({
      ruleId: 'final_normalization',
      triggered: true,
      beforeStack: [...catalogIds],
      afterStack: next,
      changes: removed.map((r) => `removed:${r}`),
      reason: 'unknown_catalog_id',
    });
  }
  return next;
}

/**
 * Apply deterministic rules to the catalog portion of `canonical_stack`, preserving custom entries.
 */
export function evaluateArchitectRules(
  userPrompt: string,
  primaryGoal: string,
  stack: readonly CanonicalStackEntry[]
): EvaluateArchitectRulesResult {
  const { catalogIds: rawCatalog, custom } = splitCatalogEntries(stack);
  const originalOrder = new Map<string, number>();
  rawCatalog.forEach((id, i) => {
    if (!originalOrder.has(id)) originalOrder.set(id, i);
  });
  const requestedIds = new Set(rawCatalog);

  const events: ArchitectRuleEvent[] = [];
  const traces: RuleTrace[] = [];

  let working = dropUnknownCatalogIds(rawCatalog, events, traces);
  working = runRedundancy(working, requestedIds, originalOrder, events, traces);
  // Audit § 2.11 verified — all transactional-email and SMS tools share
  // `email_and_messaging` category in the current catalog, so
  // `runRedundancy` above already collapses resend + sendgrid + twilio
  // pile-ups. A separate capability-cluster pass would over-trigger on
  // cross-category tools that happen to carry the email capability
  // incidentally (e.g. propelauth lives in `authentication` but has
  // transactional-email). No further action — the existing category
  // gate is the right answer here.
  // Phase 7.9 — dedup overlapping BaaS platforms (Supabase + Firebase, etc).
  // Runs AFTER runRedundancy so per-category dedup decisions are final, and
  // BEFORE runInfrastructure so a dropped BaaS can't claim the auth+DB slot.
  working = runBaasRedundancy(working, requestedIds, originalOrder, events, traces);
  working = runInfrastructure(working, requestedIds, originalOrder, events, traces, custom);
  working = runCompatibility(userPrompt, working, requestedIds, originalOrder, events, traces, custom);
  working = runCostOptimization(primaryGoal, userPrompt, working, requestedIds, originalOrder, events, traces);
  working = runFinalDedup(working, events, traces);

  const mergedStack: CanonicalStackEntry[] = [...working, ...custom];
  const flags = legacyFlagsFromEvents(events);

  return { stack: mergedStack, flags, events, traces };
}

/**
 * Minimal markdown for tests / legacy: expand `DEDUPLICATED` flags into bullets.
 */
export function fallbackArchitectNoteFromFlags(flags: string[]): string {
  const lines: string[] = [];
  for (const f of flags) {
    const t = f.trim();
    if (!t.startsWith('DEDUPLICATED:')) continue;
    const kept = t.match(/Kept:\s*(.+?)\.\s*Omitted:/i)?.[1]?.trim();
    const omitted = t.match(/Omitted:\s*(.+?)\.?\s*$/i)?.[1]?.trim();
    if (kept) lines.push(`- Kept: ${kept}`);
    if (omitted) lines.push(`- Omitted: ${omitted}`);
  }
  return lines.join('\n').trim();
}
