/**
 * Zod schemas + JSON-schema + cache parser for the Architecture Decision
 * Records feature ("Why this, not that?" side panel).
 *
 * Three concerns colocated:
 *   1. The OpenAI-style JSON schema constant handed to the LLM.
 *   2. The Zod schema that validates the LLM's response shape.
 *   3. The safety-contract validator that closes the loop (no hallucinated
 *      tool ids, no out-of-pool picks, no duplicates) — spec § 7.4.
 *   4. The L2 cache parser + version stamper, with read-side tolerance
 *      for schema drift and unknown tool ids.
 *
 * See [docs/Feature-Specification-Architecture-Decision-Records.md](../../docs/Feature-Specification-Architecture-Decision-Records.md)
 * § 7-9 for the full design.
 */
import { z } from 'zod';

import { ARCHITECTURE_DECISIONS_SCHEMA_VERSION } from '@/lib/catalog/architecture-decisions';

// ─────────────────────────────────────────────────────────────────────────────
// Zod — LLM response shape
// ─────────────────────────────────────────────────────────────────────────────

/**
 * LLM response shape. Cap of 4 picks per spec § 0 (1-4 alternatives shown).
 * Min of 1 enforces "if the LLM can write anything useful, prefer that over
 * an empty-array UI path" — spec § 7.4. Empty pools short-circuit BEFORE the
 * LLM call so we never reach the validator with zero candidates anyway.
 *
 * `tradeoff` min of 20 chars filters out terse non-answers like "Cheaper.";
 * max of 120 chars enforces the spec's 1-line tradeoff constraint.
 */
export const architectureDecisionsResponseZod = z.object({
  picks: z
    .array(
      z.object({
        tool_id: z.string().min(1).max(120),
        tradeoff: z.string().min(20).max(120),
      }),
    )
    .min(1)
    .max(4),
});

export type ArchitectureDecisionsResponse = z.infer<
  typeof architectureDecisionsResponseZod
>;

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI-style JSON Schema — passed to `generateStructured`
// ─────────────────────────────────────────────────────────────────────────────

/**
 * OpenAI / DeepSeek `response_format.json_schema` payload. `strict: true`
 * prevents the model from emitting additional properties; `additionalProperties:
 * false` rejects key drift. Bounds match the Zod schema — defense in depth.
 */
export const ARCHITECTURE_DECISIONS_JSON_SCHEMA = {
  name: 'architecture_decisions',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      picks: {
        type: 'array' as const,
        minItems: 1,
        maxItems: 4,
        items: {
          type: 'object' as const,
          properties: {
            tool_id: {
              type: 'string' as const,
              description:
                'A catalog id from the CANDIDATE_POOL. Never invent an id outside the pool.',
            },
            tradeoff: {
              type: 'string' as const,
              minLength: 20,
              maxLength: 120,
              description:
                'One sentence (≤120 chars) explaining when the user would prefer this alternative over the incumbent. Project-focused, no internal system terms.',
            },
          },
          required: ['tool_id', 'tradeoff'],
          additionalProperties: false,
        },
      },
    },
    required: ['picks'],
    additionalProperties: false,
  },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Safety contract (spec § 7.4) — runs INSIDE generateStructured's validator
// ─────────────────────────────────────────────────────────────────────────────

export type SafetyContractContext = {
  /** The candidate pool the LLM was given. Picks MUST come from this set. */
  candidatePool: readonly string[];
  /** Live catalog id set. Picks MUST exist in the catalog (defense in depth). */
  catalogIdSet: ReadonlySet<string>;
};

export type SafetyContractResult =
  | { ok: true; value: ArchitectureDecisionsResponse }
  | { ok: false; errorSummary: string };

/**
 * Wrap the Zod parse with the spec § 7.4 safety contract:
 *   - Every `picks[].tool_id` is in the candidate pool
 *   - Every `picks[].tool_id` is in the live catalog
 *   - No duplicate `tool_id`s within the picks
 *
 * Returning an error string here triggers a `generateStructured` repair retry
 * with the message echoed back to the model. After the retry budget is
 * spent, the route surfaces a 502 + cache integrity preserved (no L2 write).
 */
export function validateArchitectureDecisionsResponse(
  raw: unknown,
  ctx: SafetyContractContext,
): SafetyContractResult {
  const parsed = architectureDecisionsResponseZod.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ')
      .slice(0, 1500);
    return { ok: false, errorSummary: `Zod shape mismatch — ${issues}` };
  }

  const poolSet = new Set(ctx.candidatePool);
  const seenIds = new Set<string>();
  for (const p of parsed.data.picks) {
    if (!poolSet.has(p.tool_id)) {
      return {
        ok: false,
        errorSummary: `picks[].tool_id "${p.tool_id}" is not in the CANDIDATE_POOL. Allowed ids: ${ctx.candidatePool.join(', ')}.`,
      };
    }
    if (!ctx.catalogIdSet.has(p.tool_id)) {
      return {
        ok: false,
        errorSummary: `picks[].tool_id "${p.tool_id}" does not exist in the live catalog.`,
      };
    }
    if (seenIds.has(p.tool_id)) {
      return {
        ok: false,
        errorSummary: `picks[] contains duplicate tool_id "${p.tool_id}". Each pick must reference a different tool.`,
      };
    }
    seenIds.add(p.tool_id);
  }
  return { ok: true, value: parsed.data };
}

// ─────────────────────────────────────────────────────────────────────────────
// L2 cache — per-blueprint JSONB shape + read-side parser
// ─────────────────────────────────────────────────────────────────────────────

/**
 * On-disk cache entry per clicked tool. Matches spec § 9.2.
 *
 * `display_name` + `docs_url` are denormalized from the catalog at write
 * time so a regenerated blueprint's panel doesn't fall apart if the
 * catalog row is renamed later. Spec § 9.4 freezes the entry forever —
 * to refresh, the user regenerates the blueprint.
 *
 * `category_label` + `tier_badge` were added later so the ADR panel
 * shows the SAME authoritative labels as the Recommended Stack card
 * (no client-side derivation). They are `.nullish()` — both optional
 * AND nullable — so cached entries written BEFORE this addition (which
 * lack the keys entirely) continue to deserialize cleanly. New entries
 * always write them as strings or `null` (when the catalog lookup
 * misses, e.g. catalog drift between write-time and lookup-time).
 *
 * Don't bump `ARCHITECTURE_DECISIONS_SCHEMA_VERSION` for additive,
 * nullable fields — the version literal in the entry schema only
 * needs to bump on a breaking shape change, not on widened reads.
 */
export const cachedAlternativeZod = z.object({
  tool_id: z.string().min(1).max(120),
  display_name: z.string().min(1).max(120),
  tradeoff: z.string().min(20).max(120),
  docs_url: z.string().url().nullable(),
  category_label: z.string().min(1).max(80).nullish(),
  tier_badge: z.string().min(1).max(80).nullish(),
});

export type CachedAlternative = z.infer<typeof cachedAlternativeZod>;

export const architectureDecisionsCacheEntryZod = z.object({
  schema_version: z.literal(ARCHITECTURE_DECISIONS_SCHEMA_VERSION),
  generated_at: z.string().datetime(),
  alternatives: z.array(cachedAlternativeZod).min(1).max(4),
});

export type ArchitectureDecisionsCacheEntry = z.infer<
  typeof architectureDecisionsCacheEntryZod
>;

/**
 * Full L2 cache shape — `Record<toolId, entry>`. Keyed by the clicked tool
 * id, one entry per tool the user has clicked since the blueprint's
 * current version was generated.
 */
export const architectureDecisionsCacheZod = z.record(
  z.string().min(1).max(120),
  architectureDecisionsCacheEntryZod,
);

export type ArchitectureDecisionsCache = z.infer<
  typeof architectureDecisionsCacheZod
>;

/**
 * Read-side parser. Mirrors the database-schema-cache parser:
 *   - Returns `null` if the column is null (legacy / never-written).
 *   - Returns `null` if the column is corrupt JSON / unknown shape — the
 *     route logs a Sentry warning + regenerates cleanly.
 *   - Per-entry tolerant: a single bad entry filters out, the rest survive
 *     (entries are independent — one bad entry shouldn't poison the others).
 *   - Schema-version mismatch on an entry → that entry filters out (forces a
 *     clean L3 regen for THAT tool, leaves the rest cached).
 */
export function parseArchitectureDecisionsCache(
  raw: unknown,
): ArchitectureDecisionsCache | null {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: ArchitectureDecisionsCache = {};
  let recoveredAny = false;
  for (const [toolId, entry] of Object.entries(raw as Record<string, unknown>)) {
    const parsed = architectureDecisionsCacheEntryZod.safeParse(entry);
    if (parsed.success) {
      out[toolId] = parsed.data;
      recoveredAny = true;
    }
    // Version-mismatch / shape-mismatch entries silently drop. The next
    // click on that tool re-fires the LLM and writes a fresh entry.
  }
  if (!recoveredAny) {
    // The column had SOMETHING but nothing recovered — caller logs a
    // Sentry warning before regenerating from L3.
    return Object.keys(raw).length === 0 ? {} : null;
  }
  return out;
}

/**
 * Stamp a fresh entry with the current schema version + generated_at
 * timestamp before writing to L2. Mirrors `stampDatabaseSchemaVersion`.
 *
 * Caller supplies `generatedAt` (the route stamps it once per cold path).
 * Pure — safe to memoize over a single request.
 */
export function buildCacheEntry(args: {
  alternatives: readonly CachedAlternative[];
  generatedAt: string;
}): ArchitectureDecisionsCacheEntry {
  return {
    schema_version: ARCHITECTURE_DECISIONS_SCHEMA_VERSION,
    generated_at: args.generatedAt,
    alternatives: [...args.alternatives] as ArchitectureDecisionsCacheEntry['alternatives'],
  };
}
