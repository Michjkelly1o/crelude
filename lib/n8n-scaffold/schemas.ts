/**
 * Output schemas + cache shape for the Automated n8n Workflow Scaffolding
 * feature (`/api/n8n-scaffold`).
 *
 * Three layers of validation live here:
 *
 *   1. `N8N_WRAPPER_JSON_SCHEMA` — OpenAI `response_format` strict schema. The
 *      AI must return EXACTLY two string keys: `n8n_json` and
 *      `instructional_markdown`. We do NOT try to express the inner n8n
 *      workflow shape in JSON Schema strict mode (its `connections` object
 *      uses dynamic keys + the `parameters` blob is freeform — both rejected
 *      by `additionalProperties: false`). The wrapper guarantees the OUTER
 *      shape; server-side Zod handles the inner shape after `JSON.parse`.
 *
 *   2. `parsedN8nWorkflowSchema` — Zod for the inner parsed workflow shape
 *      (`{ nodes, connections }`). Runs server-side after the JSON.parse
 *      step. Defense-in-depth: even though the safety contract in
 *      `lib/n8n-scaffold/safety.ts` re-validates after normalization, the
 *      first parse must already pass this shape.
 *
 *   3. `n8nWorkflowsCacheSchema` — Zod for the L2 JSONB column. Used on
 *      read to detect data drift if the schema_version bumps.
 *
 * Same pattern as `lib/database-schema/schemas.ts` so the two features age
 * together. Keep them in sync if either evolves.
 */

import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// Cache schema versioning
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Bumped whenever the SHAPE of cached entries changes in a non-additive way.
 * Cached entries with a mismatched `schema_version` are treated as misses
 * (not corrupted) — the next user click regenerates. Prevents silent UX
 * regressions when we ever evolve the cache layout.
 *
 * v1: { n8n_json (parsed object), instructional_markdown, generated_at, schema_version }
 */
export const N8N_SCAFFOLD_SCHEMA_VERSION = 1 as const;

// ─────────────────────────────────────────────────────────────────────────────
// Inner workflow shape (the parsed `n8n_json` value)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One n8n node — minimal field set we require. `parameters` is freeform on
 * purpose: every n8n node type has its own parameter shape and trying to
 * enforce them all would be a never-ending maintenance burden. The safety
 * module sanitizes string values inside this blob.
 *
 * `notes` is optional in raw output; the safety pass guarantees a string OR
 * removes the field if the AI produced garbage.
 */
export const n8nNodeSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  type: z.string().min(1).max(120),
  typeVersion: z.number().int().nonnegative(),
  position: z.tuple([z.number(), z.number()]),
  parameters: z.record(z.string(), z.unknown()),
  notes: z.string().max(2_000).optional(),
});

/**
 * n8n's connection format:
 *   {
 *     "Source Node Name": {
 *       "main": [
 *         [ { "node": "Target Name", "type": "main", "index": 0 } ]
 *       ]
 *     }
 *   }
 *
 * The outer key is the SOURCE NODE NAME (not id). `main` is an array of
 * arrays — outer index = output port, inner array = targets at that port.
 * Multiple targets per port = parallel branches.
 */
const connectionTargetSchema = z.object({
  node: z.string().min(1).max(200),
  type: z.string().min(1).max(60),
  index: z.number().int().nonnegative(),
});

export const n8nConnectionsSchema = z.record(
  z.string(),
  z.object({
    main: z.array(z.array(connectionTargetSchema)),
  }),
);

/** The full inner workflow shape after `JSON.parse(n8n_json)`. */
export const parsedN8nWorkflowSchema = z.object({
  nodes: z.array(n8nNodeSchema).min(1).max(50),
  connections: n8nConnectionsSchema,
});

export type ParsedN8nWorkflow = z.infer<typeof parsedN8nWorkflowSchema>;
export type N8nNode = z.infer<typeof n8nNodeSchema>;
export type N8nConnections = z.infer<typeof n8nConnectionsSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Wrapper schema — what the LLM returns
// ─────────────────────────────────────────────────────────────────────────────

/**
 * What the model returns (after Structured Outputs). `n8n_json` is a STRING
 * holding a stringified JSON object; we parse it server-side. This is the
 * only way to coexist with OpenAI strict mode given n8n's dynamic-key
 * connections + freeform parameters.
 */
export const n8nWrapperResponseZod = z.object({
  n8n_json: z.string().min(1).max(40_000),
  instructional_markdown: z.string().max(8_000),
});

export type N8nWrapperResponse = z.infer<typeof n8nWrapperResponseZod>;

/**
 * OpenAI `response_format: { type: 'json_schema', strict: true }` definition.
 * Two strings only — DON'T add inner-shape fields here, they'll fail strict
 * mode the moment dynamic keys or freeform values land.
 */
export const N8N_WRAPPER_JSON_SCHEMA = {
  name: 'n8n_scaffold_response',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      n8n_json: {
        type: 'string' as const,
        description:
          'A stringified JSON object containing the n8n workflow. Must parse to an object with two keys: `nodes` (array, max 10 entries) and `connections` (object keyed by source node name). Do NOT pretty-print; emit compact JSON.',
      },
      instructional_markdown: {
        type: 'string' as const,
        description:
          'Markdown text shown below the code viewer. Explains the workflow to a beginner: what it does, what sub-workflows the user must build (if this is a coordinator), and what credentials to set up. Keep under 600 words.',
      },
    },
    required: ['n8n_json', 'instructional_markdown'],
    additionalProperties: false,
  },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Cache entry + cache column shape
// ─────────────────────────────────────────────────────────────────────────────

/** One frozen scaffold (parent OR a single sub-workflow). */
export const n8nScaffoldEntrySchema = z.object({
  /** Cache schema version at the time of write. Mismatches → treat as miss. */
  schema_version: z.literal(N8N_SCAFFOLD_SCHEMA_VERSION),
  n8n_json: parsedN8nWorkflowSchema,
  instructional_markdown: z.string().max(8_000),
  generated_at: z.string().min(20).max(40),
});

export type N8nScaffoldEntry = z.infer<typeof n8nScaffoldEntrySchema>;

/**
 * The shape stored in `blueprints.n8n_workflows_cache`. Keyed by PRIMARY NODE
 * ID. Each entry holds:
 *   - `parent`: the coordinator scaffold (always populated when the entry exists)
 *   - `sub_workflows`: map from Execute Workflow node id → its drill-down scaffold
 *
 * Sub-workflow map starts empty; entries arrive on user clicks (PR 3).
 */
export const n8nPrimaryEntrySchema = z.object({
  parent: n8nScaffoldEntrySchema,
  sub_workflows: z.record(z.string(), n8nScaffoldEntrySchema),
});

export type N8nPrimaryEntry = z.infer<typeof n8nPrimaryEntrySchema>;

export const n8nWorkflowsCacheSchema = z.record(z.string(), n8nPrimaryEntrySchema);

export type N8nWorkflowsCache = z.infer<typeof n8nWorkflowsCacheSchema>;

/**
 * Parse the raw `n8n_workflows_cache` JSONB column on read. Strict — entries
 * with a mismatched `schema_version` or malformed shape are TRIMMED (not the
 * whole cache discarded), so one corrupt primary entry can't poison the rest.
 *
 * Returns `{}` (empty cache) if the column is null or unrecognizable.
 */
export function parseN8nWorkflowsCache(raw: unknown): N8nWorkflowsCache {
  if (raw == null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) return {};

  const out: N8nWorkflowsCache = {};
  for (const [primaryId, entry] of Object.entries(raw as Record<string, unknown>)) {
    const parsed = n8nPrimaryEntrySchema.safeParse(entry);
    if (parsed.success) {
      out[primaryId] = parsed.data;
      continue;
    }
    // Try the relaxed shape: maybe `sub_workflows` is missing on a v0-ish row.
    // Salvage just the parent if it parses cleanly.
    if (typeof entry === 'object' && entry !== null) {
      const e = entry as Record<string, unknown>;
      const parentOnly = n8nScaffoldEntrySchema.safeParse(e.parent);
      if (parentOnly.success) {
        out[primaryId] = { parent: parentOnly.data, sub_workflows: {} };
      }
    }
  }
  return out;
}
