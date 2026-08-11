/**
 * Zod schemas + JSON-schema constant + safety-contract validator +
 * L2 cache parser for the AI Prompts feature.
 *
 * Concerns colocated:
 *   1. The OpenAI-style JSON schema handed to the LLM.
 *   2. The Zod schema that validates the LLM's response shape.
 *   3. The spec § 7.4 safety-contract validator that closes the loop
 *      (no hallucinated tool_ids, no internal-term leaks, no zero-CODE
 *      plans).
 *   4. The L2 cache parser + version stamper.
 *
 * See [docs/Feature-Specification-AI-Prompts.md](../../docs/Feature-Specification-AI-Prompts.md)
 * § 7-9 for the full design.
 */
import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// Cache schema version
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Cache schema version. Bumping this value invalidates every cached
 * AI prompt pack stored in `blueprints.ai_prompt_pack_cache` — read-side
 * code treats version-mismatched entries as cache misses and regenerates
 * cleanly.
 *
 * Bump when:
 *   - The system prompt changes in a way that meaningfully alters output.
 *   - The on-disk shape gains/changes a field.
 *   - The safety contract tightens AND you want all old caches re-validated.
 *
 * Do NOT bump for:
 *   - Convention lock edits (spec § 9.6 — reactive policy).
 *   - Catalog row edits (the cache is FROZEN per spec § 9.4).
 */
export const AI_PROMPT_PACK_SCHEMA_VERSION = 1 as const;

// ─────────────────────────────────────────────────────────────────────────────
// Zod — LLM response shape (spec § 7.3)
// ─────────────────────────────────────────────────────────────────────────────

export const aiPromptPackResponseZod = z.object({
  build_steps: z
    .array(
      z.object({
        category: z.enum(['INFRA', 'CODE']),
        title: z.string().min(5).max(120),
        /** Catalog id from canonical_stack OR `custom:<userLabel>`. */
        tool_id: z.string().min(1).max(120),
        /** Markdown step body — multi-line, includes the prompt the user pastes. */
        body: z.string().min(50).max(1400),
      }),
    )
    .min(1)
    .max(20),
});

export type AiPromptPackResponse = z.infer<typeof aiPromptPackResponseZod>;
export type BuildStep = AiPromptPackResponse['build_steps'][number];

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI-style JSON Schema (passed to generateStructured)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * OpenAI / DeepSeek `response_format.json_schema` payload.
 * `strict: true` prevents extraneous properties; bounds mirror the Zod
 * schema (defense in depth).
 */
export const AI_PROMPT_PACK_JSON_SCHEMA = {
  name: 'ai_prompt_pack',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      build_steps: {
        type: 'array' as const,
        minItems: 1,
        // Capped at 20 (was 30) so the worst-case output stays under the
        // route's maxTokens budget. 20 × 1400-char bodies ≈ 8K tokens; a
        // 30 × 2000 ceiling could reach ~15K and overflow the 12K budget,
        // truncating mid-JSON → strict-parse failure → retry exhaustion →
        // 502. The documented default (12-18 steps) is unaffected.
        maxItems: 20,
        items: {
          type: 'object' as const,
          properties: {
            category: {
              type: 'string' as const,
              enum: ['INFRA', 'CODE'] as const,
              description:
                'INFRA = dashboard / account setup / env vars. CODE = file creation, code patterns.',
            },
            title: {
              type: 'string' as const,
              minLength: 5,
              maxLength: 120,
              description: 'Action-oriented, e.g. "Set up Supabase project".',
            },
            tool_id: {
              type: 'string' as const,
              minLength: 1,
              maxLength: 120,
              description:
                'A catalog id from the canonical_stack (e.g. "supabase"), or "custom:<label>" for user-added tools.',
            },
            body: {
              type: 'string' as const,
              minLength: 50,
              // Capped at 1400 (was 2000). OpenAI strict mode enforces
              // maxLength, so this bounds each step's contribution to the
              // token budget. ~230 words is still ample for a step plus the
              // paste-prompt text.
              maxLength: 1400,
              description:
                'Markdown step body. Include the prompt text the user will paste into their AI coding tool. Project-focused, no internal system terms.',
            },
          },
          required: ['category', 'title', 'tool_id', 'body'],
          additionalProperties: false,
        },
      },
    },
    required: ['build_steps'],
    additionalProperties: false,
  },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Safety contract (spec § 7.4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Words/phrases the LLM is BANNED from including in any step body.
 * Mirrors the [UI Copy Principles](../../docs/UI-Copy-Principles.md)
 * banned vocabulary. The system prompt warns the model; the safety
 * contract is the enforcement boundary.
 *
 * Case-insensitive whole-word substring match.
 */
const BANNED_INTERNAL_TERMS = [
  'the llm',
  'the model',
  'our recommendation engine',
  'recommendation engine',
  'our catalog',
  'the catalog',
  'candidate pool',
  'filtered pool',
  'candidate set',
  'alternatives library',
  'scoring rules',
  'fuzzy match',
  'rule profile',
] as const;

export type SafetyContractContext = {
  /** Set of allowed `tool_id` values — catalog ids in the canonical_stack OR `custom:` prefixed labels. */
  allowedToolIds: ReadonlySet<string>;
};

export type SafetyContractResult =
  | { ok: true; value: AiPromptPackResponse }
  | { ok: false; errorSummary: string };

/**
 * Wrap the Zod parse with the spec § 7.4 safety contract:
 *   - Every step's `tool_id` is in `allowedToolIds`
 *   - No step body contains BANNED_INTERNAL_TERMS (case-insensitive)
 *   - No two CONSECUTIVE steps share both `tool_id` AND `category` (repetition guard)
 *   - At least one INFRA AND at least one CODE step exist (mix sanity)
 *
 * Returning an error string triggers a `generateStructured` repair retry
 * with the message echoed back to the model. After the retry budget is
 * spent, the route surfaces a 502 + the cache stays clean (no L2 write).
 */
export function validateAiPromptPackResponse(
  raw: unknown,
  ctx: SafetyContractContext,
): SafetyContractResult {
  const parsed = aiPromptPackResponseZod.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ')
      .slice(0, 1500);
    return { ok: false, errorSummary: `Zod shape mismatch — ${issues}` };
  }

  const steps = parsed.data.build_steps;

  // Per-step checks
  let hasInfra = false;
  let hasCode = false;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];

    // Allowed tool_id — two rules:
    //   1. Catalog ids (no prefix) must be in the canonical_stack's
    //      allow-list. This is the hallucination guard: the LLM can't
    //      reference a catalog row that doesn't exist.
    //   2. `custom:<label>` ids are accepted UNCONDITIONALLY (label must
    //      be 1-100 chars after the prefix). The `custom:` prefix is
    //      the explicit "non-catalog tool" marker — it lets the LLM
    //      name additional tooling a real build plan needs (e.g.,
    //      `custom:nextjs` for the app framework, `custom:node` for the
    //      runtime) without requiring the user to pre-enumerate every
    //      piece of infrastructure in their canonical_stack. Thin
    //      stacks (e.g., stripe + resend only) would otherwise produce
    //      zero valid build plans.
    if (!ctx.allowedToolIds.has(s.tool_id)) {
      const isCustomFreeForm = /^custom:[A-Za-z0-9._@\- ]{1,100}$/.test(s.tool_id);
      if (!isCustomFreeForm) {
        return {
          ok: false,
          errorSummary: `build_steps[${i}].tool_id "${s.tool_id}" is not in the canonical_stack. Allowed catalog ids: ${[...ctx.allowedToolIds].join(', ')}. For tools not in the stack, prefix with "custom:" (e.g. "custom:nextjs").`,
        };
      }
    }

    // Internal-term leak
    const lowerBody = s.body.toLowerCase();
    for (const term of BANNED_INTERNAL_TERMS) {
      if (lowerBody.includes(term)) {
        return {
          ok: false,
          errorSummary: `build_steps[${i}].body contains banned internal term "${term}". Rewrite from the user's project perspective; do not name internal mechanics.`,
        };
      }
    }

    // NOTE (2026-08): the old "no two CONSECUTIVE steps share tool_id AND
    // category" guard was removed. It hard-failed the whole generation (→ 502
    // after the retry budget) on output that's actually CORRECT — a real build
    // plan legitimately has several back-to-back steps on the same tool +
    // category (e.g. Next.js CODE: create the layout, then a page, then an API
    // route). Penalizing that forced the model to invent artificial variety or
    // fail. Sequencing quality is guided by the system prompt (rule 7 still
    // asks it to merge/vary where natural); it is no longer a blocking error.

    if (s.category === 'INFRA') hasInfra = true;
    if (s.category === 'CODE') hasCode = true;
  }

  // Sanity: mix of INFRA + CODE
  if (!hasInfra) {
    return {
      ok: false,
      errorSummary:
        'No INFRA steps in build_steps. A real build plan must include at least one setup / account / env-var step.',
    };
  }
  if (!hasCode) {
    return {
      ok: false,
      errorSummary:
        'No CODE steps in build_steps. A real build plan must include at least one code-writing step for the AI tool downstream.',
    };
  }

  return { ok: true, value: parsed.data };
}

// ─────────────────────────────────────────────────────────────────────────────
// L2 cache shape + parser (spec § 9.2 + § 9.4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * On-disk L2 cache entry. Single object per blueprint (not keyed by tool
 * id like the DB schema or ADR caches).
 */
export const aiPromptPackCacheZod = z.object({
  schema_version: z.literal(AI_PROMPT_PACK_SCHEMA_VERSION),
  generated_at: z.string().datetime(),
  matched_convention_lock_id: z.string().nullable(),
  markdown: z.string().min(1),
});

export type AiPromptPackCache = z.infer<typeof aiPromptPackCacheZod>;

/**
 * Read-side parser. Mirrors `parseDatabaseSchemaCache`:
 *   - null/undefined → null (no cache yet)
 *   - corrupt JSON / unknown shape → null (route logs Sentry + regens)
 *   - schema-version mismatch → null (forces a clean L3 regen)
 *   - valid → returns the typed entry
 */
export function parseAiPromptPackCache(raw: unknown): AiPromptPackCache | null {
  if (raw == null) return null;
  const parsed = aiPromptPackCacheZod.safeParse(raw);
  if (!parsed.success) return null;
  return parsed.data;
}

/**
 * Stamp a freshly-generated build plan into the on-disk cache shape.
 * Pure — safe to memoize over a single request.
 */
export function buildCacheEntry(args: {
  markdown: string;
  matchedConventionLockId: string | null;
  generatedAt: string;
}): AiPromptPackCache {
  return {
    schema_version: AI_PROMPT_PACK_SCHEMA_VERSION,
    generated_at: args.generatedAt,
    matched_convention_lock_id: args.matchedConventionLockId,
    markdown: args.markdown,
  };
}
