import { z } from 'zod';

import { getCatalogIdSet } from '@/lib/catalog/lookup';
import { TOOL_CATEGORIES } from '@/lib/catalog/types';

const toolCategoryEnum = z.enum(
  TOOL_CATEGORIES as unknown as [string, ...string[]]
);

/**
 * Known catalog tool id (see [lib/catalog/data.ts](../catalog/data.ts)).
 * Tight string + membership check — not an unbounded `z.string()`.
 */
export const catalogStackIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Catalog id must be alphanumeric, underscore, or hyphen')
  .refine((id) => getCatalogIdSet().has(id), {
    message: 'Unknown catalog tool id (not in core + extended baseline)',
  });

/**
 * Escape hatch for tools outside the catalog (specialized / best-in-class per
 * [docs/core_tools.md](../../docs/core_tools.md) CRITICAL SPECIALIZATION RULE).
 */
export const stackCustomToolSchema = z.object({
  is_custom: z.literal(true),
  name: z.string().min(1).max(120),
  category: toolCategoryEnum,
  website: z.string().url().max(500),
  reason: z.string().min(1).max(2_000),
  /**
   * Phase 8.6 — OPTIONAL capability tags the LLM can declare on a custom
   * tool to make it visible to the architect's feature-detection rules.
   *
   * Why optional: backwards-compat. Pre-Phase-8.6 custom tools were
   * opaque; new ones can opt in by tagging themselves with
   * `'payment-gateway'`, `'transactional-email'`, etc. (the same enum
   * `KNOWN_CAPABILITIES` validates for catalog rows). The architect's
   * `runInfrastructure` / `runCompatibility` rules add these to the
   * working capability union so e.g. a custom "Outseta" tagged
   * `payment-gateway` triggers `payments_need_transactional_email`
   * just like a catalog Stripe would.
   *
   * Validation is loose at this layer (z.string().max() — not the
   * full KNOWN_CAPABILITIES enum) so a Step-A LLM that emits a tag
   * we haven't added yet doesn't get rejected — `capabilityUnion`
   * in architect-rules normalizes via the existing `normalize()`
   * helper and quietly ignores tags it can't match.
   */
  capabilities: z.array(z.string().min(1).max(64)).max(16).optional(),
});

/**
 * One stack entry: either a **catalog id** or a **structured custom** recommendation.
 */
export const canonicalStackEntrySchema = z.union([
  catalogStackIdSchema,
  stackCustomToolSchema,
]);

export const canonicalStackArraySchema = z.array(canonicalStackEntrySchema).max(32);

export type StackCustomTool = z.infer<typeof stackCustomToolSchema>;
export type CanonicalStackEntry = z.infer<typeof canonicalStackEntrySchema>;

export function isCatalogStackIdEntry(e: CanonicalStackEntry): e is string {
  return typeof e === 'string';
}

export function isStackCustomToolEntry(e: CanonicalStackEntry): e is StackCustomTool {
  return typeof e === 'object' && e !== null && e.is_custom === true;
}

/**
 * Stable list of catalog ids plus custom rows (for downstream Steps B/C and invariants).
 */
export function expandCanonicalStackEntries(
  entries: readonly CanonicalStackEntry[]
): { catalogIds: string[]; customTools: StackCustomTool[] } {
  const catalogIds: string[] = [];
  const customTools: StackCustomTool[] = [];
  for (const e of entries) {
    if (isCatalogStackIdEntry(e)) catalogIds.push(e);
    else customTools.push(e);
  }
  return { catalogIds, customTools };
}
