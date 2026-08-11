/**
 * Output schemas for the Database Schema Generation route (`/api/database-schema`).
 *
 * Three buckets with different output shapes (per spec § 5):
 *   - `schema-sql`    → raw SQL + Prisma model definitions
 *   - `schema-nosql`  → backend rules/models + JSON document mock
 *   - `schema-custom` → proprietary DSL (Convex/EdgeDB/SurrealQL/etc.) + JSON document mock
 *
 * Each bucket has TWO sibling schemas:
 *   - A Zod schema for runtime validation of the LLM's response (and parse-time
 *     hydration of the cached `database_schema_cache` JSONB column).
 *   - An OpenAI `response_format: { type: 'json_schema' }` definition that
 *     constrains the model's output at generation time.
 *
 * The two MUST stay in lockstep — if you add a field to one, add it to the other,
 * or structured outputs will validate but Zod will reject (or vice-versa).
 */

import { z } from 'zod';

/**
 * Cache schema version for `blueprints.database_schema_cache` entries.
 *
 * Bumped whenever the cached shape changes in a way old entries can't
 * survive (new required field, renamed field, narrower union member).
 * Cached entries with a mismatched `schema_version` are treated as misses
 * — `parseDatabaseSchemaCache` returns null for them and the next user
 * click triggers a fresh OpenAI call that writes the new shape.
 *
 * Mirrors the `N8N_SCAFFOLD_SCHEMA_VERSION` pattern in
 * lib/n8n-scaffold/schemas.ts.
 *
 * Version history:
 *   v1: { capability, sql|rules|proprietary, prisma|json_structure, schema_version }
 */
export const DATABASE_SCHEMA_VERSION = 1 as const;

// ─────────────────────────────────────────────────────────────────────────────
// Wire schemas (what the LLM emits) — no schema_version field; the route
// stamps that on AFTER validation. Keeps the OpenAI prompt + json_schema
// stable when we bump the cache version without changing the wire format.
// ─────────────────────────────────────────────────────────────────────────────

/** Bucket A — SQL + Prisma for relational databases. */
export const sqlSchemaResponseZod = z.object({
  capability: z.literal('schema-sql'),
  sql: z.string().min(1).max(20_000),
  prisma: z.string().min(1).max(20_000),
});

/** Bucket B — Backend rules/models + JSON document structure for NoSQL stores. */
export const nosqlSchemaResponseZod = z.object({
  capability: z.literal('schema-nosql'),
  rules: z.string().min(1).max(20_000),
  json_structure: z.string().min(1).max(20_000),
});

/** Bucket C — Proprietary DSL + JSON document structure for typed-graph stores. */
export const customSchemaResponseZod = z.object({
  capability: z.literal('schema-custom'),
  proprietary: z.string().min(1).max(20_000),
  json_structure: z.string().min(1).max(20_000),
});

/**
 * Tagged-union discriminated by `capability`. The route always returns one of
 * these three shapes; the client switches on `capability` to pick the right
 * tab labels + syntax highlighter language.
 */
export const databaseSchemaResponseZod = z.discriminatedUnion('capability', [
  sqlSchemaResponseZod,
  nosqlSchemaResponseZod,
  customSchemaResponseZod,
]);

export type DatabaseSchemaResponse = z.infer<typeof databaseSchemaResponseZod>;
export type SqlSchemaResponse = z.infer<typeof sqlSchemaResponseZod>;
export type NosqlSchemaResponse = z.infer<typeof nosqlSchemaResponseZod>;
export type CustomSchemaResponse = z.infer<typeof customSchemaResponseZod>;

// ─────────────────────────────────────────────────────────────────────────────
// Cache schemas — same as wire schemas + `schema_version`. The route stamps
// the version onto the validated wire payload right before writing.
// ─────────────────────────────────────────────────────────────────────────────

const schemaVersionField = { schema_version: z.literal(DATABASE_SCHEMA_VERSION) };

export const cachedSqlSchemaResponseZod = sqlSchemaResponseZod.extend(schemaVersionField);
export const cachedNosqlSchemaResponseZod = nosqlSchemaResponseZod.extend(schemaVersionField);
export const cachedCustomSchemaResponseZod = customSchemaResponseZod.extend(schemaVersionField);

export const cachedDatabaseSchemaResponseZod = z.discriminatedUnion('capability', [
  cachedSqlSchemaResponseZod,
  cachedNosqlSchemaResponseZod,
  cachedCustomSchemaResponseZod,
]);

export type CachedDatabaseSchemaResponse = z.infer<typeof cachedDatabaseSchemaResponseZod>;

/**
 * Cache shape stored in `blueprints.database_schema_cache`:
 *   {
 *     "supabase": { capability: "schema-sql", sql: ..., prisma: ..., schema_version: 1 },
 *     "mongodb-atlas": { capability: "schema-nosql", rules: ..., json_structure: ..., schema_version: 1 }
 *   }
 *
 * Keyed by catalog tool id so multi-DB stacks store each tool's schema
 * side-by-side. Single-DB stacks just have one key — same shape, no special-
 * casing needed in the route or the UI.
 */
export type DatabaseSchemaCache = Record<string, CachedDatabaseSchemaResponse>;

export const databaseSchemaCacheZod: z.ZodType<DatabaseSchemaCache> = z.record(
  z.string(),
  cachedDatabaseSchemaResponseZod,
);

/**
 * Stamp the cache version onto a freshly-validated LLM payload before
 * writing to L2. Pure mapping — does NOT re-validate; caller already has
 * validated data from `databaseSchemaResponseZod`.
 */
export function stampDatabaseSchemaVersion(
  payload: DatabaseSchemaResponse,
): CachedDatabaseSchemaResponse {
  return { ...payload, schema_version: DATABASE_SCHEMA_VERSION };
}

/**
 * BACKWARDS-COMPAT parser for the L2 cache column.
 *
 * Handles THREE input shapes:
 *  1. Modern keyed cache with `schema_version` (the current write path).
 *  2. Pre-Phase-6.5 keyed cache WITHOUT `schema_version` — silently upgraded
 *     by stamping the current version on each entry. No regen needed.
 *  3. Pre-multi-DB single-payload — file under `fallbackToolId` + stamp.
 *
 * Returns `null` if the column is empty OR cannot be coerced into any shape.
 * Entries whose body parses but `schema_version` is on a NEW (incompatible)
 * value are treated as misses by `databaseSchemaCacheZod` and fall through
 * to the wire-shape fallback below — the next click regenerates cleanly.
 */
export function parseDatabaseSchemaCache(
  raw: unknown,
  fallbackToolId: string,
): DatabaseSchemaCache | null {
  if (raw == null) return null;

  // 1. Modern shape: keyed object, each entry has the current schema_version.
  const keyed = databaseSchemaCacheZod.safeParse(raw);
  if (keyed.success) return keyed.data;

  // 2. Pre-Phase-6.5 keyed object without `schema_version` — stamp it in
  //    on read so old caches keep working without forcing a regen.
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    const stamped: DatabaseSchemaCache = {};
    let salvaged = false;
    for (const [toolId, entry] of Object.entries(raw as Record<string, unknown>)) {
      const wire = databaseSchemaResponseZod.safeParse(entry);
      if (wire.success) {
        stamped[toolId] = stampDatabaseSchemaVersion(wire.data);
        salvaged = true;
      }
    }
    if (salvaged) return stamped;
  }

  // 3. Legacy single-payload (pre-multi-DB): file under fallbackToolId.
  const single = databaseSchemaResponseZod.safeParse(raw);
  if (single.success) {
    return { [fallbackToolId]: stampDatabaseSchemaVersion(single.data) };
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI JSON Schemas — structured-output constraints at generation time
// ─────────────────────────────────────────────────────────────────────────────
//
// OpenAI's `response_format: { type: 'json_schema', strict: true }` does not
// support `oneOf`/`anyOf` at the top level cleanly, so we keep three SEPARATE
// JSON schemas and pick the right one at request time based on the resolved
// capability bucket. Same pattern as `PIPELINE_STEP_A_JSON_SCHEMA` etc. in
// `lib/pipeline/response-schemas.ts`.

export const SCHEMA_SQL_JSON_SCHEMA = {
  name: 'database_schema_sql',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      capability: { type: 'string' as const, enum: ['schema-sql'] as const },
      sql: {
        type: 'string' as const,
        description:
          'Raw SQL statements (CREATE TABLE, CREATE INDEX, etc.) implementing the workflow. Idempotent with CREATE TABLE IF NOT EXISTS. No explanatory comments.',
      },
      prisma: {
        type: 'string' as const,
        description:
          'Prisma schema definitions matching the SQL — models, fields, relations, indexes. Generator + datasource blocks included.',
      },
    },
    required: ['capability', 'sql', 'prisma'],
    additionalProperties: false,
  },
} as const;

export const SCHEMA_NOSQL_JSON_SCHEMA = {
  name: 'database_schema_nosql',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      capability: { type: 'string' as const, enum: ['schema-nosql'] as const },
      rules: {
        type: 'string' as const,
        description:
          'Backend rules or model definitions appropriate for the selected NoSQL tool — Firebase Security Rules, Mongoose schemas, DynamoDB JSON schemas, Appwrite collection rules. No explanatory comments.',
      },
      json_structure: {
        type: 'string' as const,
        description:
          'A representative JSON document showing the shape of one collection/table — keys, types, nesting, example values. Pretty-printed.',
      },
    },
    required: ['capability', 'rules', 'json_structure'],
    additionalProperties: false,
  },
} as const;

export const SCHEMA_CUSTOM_JSON_SCHEMA = {
  name: 'database_schema_custom',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      capability: { type: 'string' as const, enum: ['schema-custom'] as const },
      proprietary: {
        type: 'string' as const,
        description:
          "Schema in the database's native DSL: EdgeDB .esdl for `gel`, SurrealQL for `surrealdb`, AQL/JSON for `arangodb`. No explanatory comments.",
      },
      json_structure: {
        type: 'string' as const,
        description:
          'A representative JSON document showing the shape of one entity/record — keys, types, nesting. Pretty-printed.',
      },
    },
    required: ['capability', 'proprietary', 'json_structure'],
    additionalProperties: false,
  },
} as const;

/** Picks the right OpenAI JSON schema + Zod schema for a given capability. */
export function pickSchemasForCapability(capability: 'schema-sql' | 'schema-nosql' | 'schema-custom') {
  switch (capability) {
    case 'schema-sql':
      return { openai: SCHEMA_SQL_JSON_SCHEMA, zod: sqlSchemaResponseZod };
    case 'schema-nosql':
      return { openai: SCHEMA_NOSQL_JSON_SCHEMA, zod: nosqlSchemaResponseZod };
    case 'schema-custom':
      return { openai: SCHEMA_CUSTOM_JSON_SCHEMA, zod: customSchemaResponseZod };
  }
}
