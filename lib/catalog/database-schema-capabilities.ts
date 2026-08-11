/**
 * Server-side helper for the Database Schema Generation feature.
 *
 * The Supabase tool catalog tags database tools with one of three capability
 * strings: `schema-sql`, `schema-nosql`, or `schema-custom`. These tags drive
 * (a) whether the canvas DB node appears at all, and (b) which set of tabs +
 * AI prompt the schema modal uses.
 *
 * The "first match wins" rule is intentional for v1: in the (rare) case where
 * a stack contains multiple database tools, we pick the first one walking the
 * canonical_stack in order. If telemetry later shows real multi-DB stacks, the
 * upgrade path is a picker UI on the canvas node — purely additive, no change
 * to this helper. See `docs/Feature-Specification-Database-Schema-Generation.md`
 * § 8.0 for the locked decision.
 *
 * IMPORTANT: exact-string match against the three tags below. Tools like
 * `wundergraph` carry unrelated `schema-composition` / `schema-registry` tags
 * for GraphQL federation — a `.startsWith('schema-')` check would incorrectly
 * light up the DB schema feature for those tools.
 */

import { getToolById } from '@/lib/catalog/lookup';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';

export type SchemaCapabilityTag = 'schema-sql' | 'schema-nosql' | 'schema-custom';

/**
 * The exact strings we look for in a catalog tool's `capabilities` array.
 * Keep this in sync with the tags added in the Supabase catalog editor.
 */
export const SCHEMA_CAPABILITY_TAGS: readonly SchemaCapabilityTag[] = [
  'schema-sql',
  'schema-nosql',
  'schema-custom',
] as const;

const SCHEMA_TAG_SET: ReadonlySet<string> = new Set(SCHEMA_CAPABILITY_TAGS);

export interface ResolvedSchemaCapability {
  /** Which bucket the tool falls into — drives the UI's tabs + the AI prompt. */
  tag: SchemaCapabilityTag;
  /** Catalog id of the database tool (e.g. `'supabase'`, `'firebase'`). */
  toolId: string;
  /** Pretty name for UI labels (e.g. `'Supabase'`). */
  toolDisplayName: string;
}

/**
 * Walk the canonical_stack in order; return the first entry that resolves to
 * a catalog tool carrying one of the three schema capability tags. Returns
 * null if no such tool is found (in which case the canvas DB node must NOT
 * be rendered).
 *
 * Custom (non-catalog) stack entries are skipped — they have no capabilities
 * we can introspect.
 */
export function resolveSchemaCapability(
  canonicalStack: readonly CanonicalStackEntry[]
): ResolvedSchemaCapability | null {
  for (const entry of canonicalStack) {
    // Custom entries are objects `{ name, ... }` with no catalog id; skip.
    if (typeof entry !== 'string') continue;
    const tool = getToolById(entry);
    if (!tool || !tool.capabilities) continue;
    for (const cap of tool.capabilities) {
      if (SCHEMA_TAG_SET.has(cap)) {
        return {
          tag: cap as SchemaCapabilityTag,
          toolId: tool.id,
          toolDisplayName: tool.displayName,
        };
      }
    }
  }
  return null;
}

/**
 * Boolean shorthand for the gate logic. Equivalent to
 * `resolveSchemaCapability(stack) !== null` but cheaper to read at call sites
 * that only need yes/no.
 */
export function hasAnyDatabaseSchemaCapability(
  canonicalStack: readonly CanonicalStackEntry[]
): boolean {
  return resolveSchemaCapability(canonicalStack) !== null;
}

/**
 * Returns ALL schema-capable tools in the stack, in canonical_stack order.
 * Drives the multi-DB picker inside `DatabaseSchemaModal` — when the result
 * has length >= 2, the modal renders a "Schema for: [tool ▾]" dropdown.
 *
 * When length === 0, the canvas DB node is not rendered at all.
 * When length === 1, the picker is hidden — modal looks identical to the
 * single-DB experience.
 *
 * De-duplicates by `toolId`: if a stack mistakenly includes the same tool
 * twice, we surface it once.
 */
export function resolveAllSchemaCapabilities(
  canonicalStack: readonly CanonicalStackEntry[]
): ResolvedSchemaCapability[] {
  const seen = new Set<string>();
  const out: ResolvedSchemaCapability[] = [];
  for (const entry of canonicalStack) {
    if (typeof entry !== 'string') continue;
    if (seen.has(entry)) continue;
    const tool = getToolById(entry);
    if (!tool || !tool.capabilities) continue;
    for (const cap of tool.capabilities) {
      if (SCHEMA_TAG_SET.has(cap)) {
        seen.add(entry);
        out.push({
          tag: cap as SchemaCapabilityTag,
          toolId: tool.id,
          toolDisplayName: tool.displayName,
        });
        break;
      }
    }
  }
  return out;
}
