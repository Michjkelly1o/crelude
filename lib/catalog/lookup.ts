import { normalizeMention } from './normalize-mention';
// Reads the CLIENT-SAFE catalog mirror so this module can be imported by
// both server pipeline code and client surfaces (FinancialToolCard,
// TemplateCard, WorkflowBaseNode) without dragging the full data.ts
// payload into the browser bundle. Server-only consumers that need
// the heavier fields (tier, estimatedCost, purpose, etc.) use
// `./lookup-server` instead.
import { ALL_CATALOG_TOOLS_CLIENT } from './catalog-client';
import { iterateExtraAliases } from './extra-aliases';
import { TOOL_CATEGORY_TO_SURVIVOR_FIELD } from './survivors';
import type { CatalogTool, CategorySurvivorMap, ToolCategoryId } from './types';
import { TOOL_CATEGORIES } from './types';

const byId = new Map(ALL_CATALOG_TOOLS_CLIENT.map((t) => [t.id, t]));

/** Normalized alias phrase → tool (from each row's optional `aliases` in data.ts). */
const catalogAliasToTool = new Map<string, CatalogTool>();
for (const t of ALL_CATALOG_TOOLS_CLIENT) {
  for (const a of t.aliases ?? []) {
    const k = normalizeMention(a);
    if (k.length === 0) continue;
    if (!catalogAliasToTool.has(k)) catalogAliasToTool.set(k, t);
  }
}
// Audit § 2.7 — supplemental aliases that live in code (out of the
// Supabase-synced `data.ts`) so the next `npm run sync-catalog` doesn't
// clobber maintainer-added shorthand. Folded into the same map the
// per-row aliases populate; per-row entries take precedence (we skip
// inserts that would override an existing key).
for (const { toolId, alias } of iterateExtraAliases()) {
  const t = byId.get(toolId);
  if (!t) continue; // unknown id — silently dropped (audit hygiene)
  const k = normalizeMention(alias);
  if (k.length === 0) continue;
  if (!catalogAliasToTool.has(k)) catalogAliasToTool.set(k, t);
}

const displayAndAliasIndex: { tool: CatalogTool; key: string }[] = [];
for (const t of ALL_CATALOG_TOOLS_CLIENT) {
  displayAndAliasIndex.push({ tool: t, key: normalizeMention(t.displayName) });
  displayAndAliasIndex.push({ tool: t, key: normalizeMention(t.id.replace(/-/g, ' ')) });
}

/**
 * O(1) id lookup; returns undefined if the id is not in the product catalog.
 */
export function getToolById(id: string): CatalogTool | undefined {
  return byId.get(id);
}

/** Frozen set of every catalog `id` (for future Zod refine / OpenAI enum). */
export function getCatalogIdSet(): ReadonlySet<string> {
  return new Set(byId.keys());
}

export const CATALOG_ID_LIST: readonly string[] = Array.from(byId.keys()).sort();

/**
 * Resolve a human or model string to a catalog row.
 * 1) Exact `id` match
 * 2) Per-tool `aliases` in [data.ts](data.ts)
 * 3) Substring: query contained in displayName, or displayName in query (word boundaries approximated)
 */
export function resolveToolMention(mention: string): CatalogTool | null {
  const raw = mention.trim();
  if (!raw) return null;

  if (byId.has(raw)) return byId.get(raw)!;

  const n = normalizeMention(raw);
  const fromRowAlias = catalogAliasToTool.get(n);
  if (fromRowAlias) return fromRowAlias;
  for (const t of ALL_CATALOG_TOOLS_CLIENT) {
    if (normalizeMention(t.id.replace(/-/g, ' ')) === n) return t;
  }

  if (n.length >= 2) {
    for (const { tool, key } of displayAndAliasIndex) {
      if (n.length >= 2 && n.length < 3 && key.length > 3) continue;
      if (n === key || (n.length >= 3 && (n.includes(key) || key.includes(n)))) {
        return tool;
      }
    }
  }

  return null;
}

export type CategoryLockResult = {
  /** First winning tool per category, in the order of first appearance in `orderedToolIds`. */
  winnersByField: CategorySurvivorMap;
  /** Ordered unique tool ids (one per category, stable order of first pick). */
  canonicalStackIds: string[];
  /** Ids that did not match any catalog entry. */
  unknownIds: string[];
};

const EMPTY_SURVIVOR_MAP = (): CategorySurvivorMap => ({
  frontend_survivor: null,
  ui_dev_survivor: null,
  database_survivor: null,
  auth_survivor: null,
  automation_survivor: null,
  payments_survivor: null,
  ai_survivor: null,
  email_survivor: null,
  analytics_survivor: null,
  cms_survivor: null,
  data_scraping_survivor: null,
  devops_survivor: null,
  core_tools_survivor: null,
});

/**
 * Deterministic "one tool per category": walk `orderedToolIds` in order; the first
 * resolved tool in each category wins (matches `step_2` survivor semantics).
 */
export function applyCategoryLockSurvivors(orderedToolIds: string[]): CategoryLockResult {
  const winnersByField = EMPTY_SURVIVOR_MAP();
  const categoryFilled = new Set<ToolCategoryId>();
  const canonicalStackIds: string[] = [];
  const unknownIds: string[] = [];

  for (const raw of orderedToolIds) {
    const t = getToolById(raw) ?? resolveToolMention(raw);
    if (!t) {
      if (raw.trim() && !unknownIds.includes(raw.trim())) unknownIds.push(raw.trim());
      continue;
    }
    if (categoryFilled.has(t.category)) continue;

    const field = TOOL_CATEGORY_TO_SURVIVOR_FIELD[t.category];
    categoryFilled.add(t.category);
    winnersByField[field] = t.displayName;
    canonicalStackIds.push(t.id);
  }

  return { winnersByField, canonicalStackIds, unknownIds };
}

/** Category keys that have no tool picked yet (for coverage checks in later phases). */
export function emptyCategorySlots(filled: ToolCategoryId[]): ToolCategoryId[] {
  const s = new Set(filled);
  return TOOL_CATEGORIES.filter((c) => !s.has(c));
}
