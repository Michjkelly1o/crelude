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
