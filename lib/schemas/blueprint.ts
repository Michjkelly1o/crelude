import { z } from 'zod';

import { MAX_PROJECT_DESCRIPTION_LENGTH } from '@/lib/guardrails/prompt-injection';
import { WORKFLOW_DEPENDENCY_SLOT_JSON_ENUM } from '@/lib/workflow-contract';

const dependencySlotEnum = z.enum(
  WORKFLOW_DEPENDENCY_SLOT_JSON_ENUM as unknown as [string, ...string[]]
);

/**
 * Node `type` from the model / JSON schema. `process` appears when the prompt names
 * lifecycle phases (Initiate / Process / Deliver); `default` is the legacy alias.
 */
export const workflowNodeTypeSchema = z.enum(['input', 'default', 'output', 'decision', 'process']);

export const workflowNodeRoleSchema = z.enum(['primary', 'tool']);

const shortText = z.string().max(2_000);
const labelText = z.string().min(1).max(400);

const punchyLabel = z.string().min(1).max(60);

/**
 * Coerces a metric field that the LLM may send as either a plain string
 * or the expected `{label, value}` object shape.
 *
 * e.g. `"Medium"` → `{ label: "Complexity", value: "Medium" }`
 */
function coerceMetricField(defaultLabel: string, valueSchema: z.ZodTypeAny) {
  return z.preprocess(
    (v) => (typeof v === 'string' ? { label: defaultLabel, value: v } : v),
    z.object({ label: punchyLabel, value: valueSchema }),
  );
}

export const heroMetricsSchema = z.object({
  complexity: coerceMetricField(
    'Complexity',
    z.preprocess(
      (v) => {
        if (typeof v !== 'string') return v;
        const u = v.trim();
        if (/^high$/i.test(u)) return 'High';
        if (/^low$/i.test(u)) return 'Low';
        return 'Medium'; // safe default for any other string
      },
      z.enum(['Low', 'Medium', 'High']),
    ),
  ),
  total_mvp_cost: z.preprocess(
    (v) =>
      typeof v === 'string'
        ? { label: 'Estimated MVP Cost', value: v }
        : v,
    z.object({ label: punchyLabel, value: z.string().min(1).max(48) }),
  ),
  blind_spots: coerceMetricField(
    'Blind Spots',
    z.string().min(1).max(80),
  ),
});

export const workflowNodeSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Node id must be alphanumeric, underscore, or hyphen'),
  /** Layout is computed client-side (Dagre); missing or dummy coords are normalized to {0,0}. */
  position: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
    })
    .optional()
    .default({ x: 0, y: 0 }),
  data: z.object({
    label: labelText,
    /** Models sometimes omit; UI tolerates empty. */
    subtext: z
      .union([shortText, z.null(), z.undefined()])
      .transform((s) => (s == null ? '' : s)),
  }),
  type: workflowNodeTypeSchema,
  role: workflowNodeRoleSchema,
});

export const workflowEdgeSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(80)
      .regex(/^[a-zA-Z0-9_-]+$/),
    source: z.string().min(1).max(80),
    target: z.string().min(1).max(80),
    animated: z.boolean(),
    label: z.union([z.string().max(200), z.null()]),
    kind: z.enum(['flow', 'dependency']),
    dependency_slot: z.union([dependencySlotEnum, z.null()]),
  })
  .superRefine((edge, ctx) => {
    if (edge.kind === 'flow') {
      if (edge.dependency_slot !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'flow edges must have dependency_slot null',
          path: ['dependency_slot'],
        });
      }
    } else {
      if (edge.dependency_slot === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'dependency edges must set dependency_slot',
          path: ['dependency_slot'],
        });
      }
    }
  });

/** Model generates up to 50 primary nodes; server compiles tool nodes + repair edges (cap 75 total). */
export const workflowGraphSchema = z
  .object({
    nodes: z.array(workflowNodeSchema).max(50),
    edges: z.array(workflowEdgeSchema).max(75),
  })
  .superRefine((g, ctx) => {
    const ids = new Set<string>();
    for (const n of g.nodes) {
      if (ids.has(n.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate node id: ${n.id}`,
          path: ['nodes'],
        });
        return;
      }
      ids.add(n.id);
    }
    for (let i = 0; i < g.edges.length; i++) {
      const e = g.edges[i];
      if (!ids.has(e.source)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Edge ${e.id} references missing source ${e.source}`,
          path: ['edges', i, 'source'],
        });
      }
      if (!ids.has(e.target)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Edge ${e.id} references missing target ${e.target}`,
          path: ['edges', i, 'target'],
        });
      }
    }
  });

/** Upper bound for Architect's Note (Step B allows ~800 words; stress prompts need headroom). */
export const ARCHITECT_ADVISORY_MAX_CHARS = 12_000;

/**
 * Step B / merged blueprint: string | null from the model, with resilience for long or malformed values.
 * Long notes are truncated so Zod never fails the whole pipeline on advisory length alone.
 */
export const architectAdvisoryFieldSchema = z.preprocess((v: unknown) => {
  if (v == null) return null;
  if (typeof v !== 'string') {
    console.warn('[schema] architect_advisory: expected string | null, got', typeof v);
    return null;
  }
  const t = v.trim();
  if (t.length === 0) return null;
  if (t.length > ARCHITECT_ADVISORY_MAX_CHARS) {
    console.warn(
      `[schema] architect_advisory truncated ${t.length} -> ${ARCHITECT_ADVISORY_MAX_CHARS}`
    );
    return t.slice(0, ARCHITECT_ADVISORY_MAX_CHARS);
  }
  return t;
}, z.union([z.string().max(ARCHITECT_ADVISORY_MAX_CHARS), z.null()]));

/**
 * Cross-field `step_4` vs. workflow tool nodes: enforced in
 * [lib/catalog/validate-step4-graph.ts](../catalog/validate-step4-graph.ts) in the
 * generate route (needs raw JSON for `_tool_audit_scratchpad`).
 */
export const techBlueprintResponseSchema = z
  .object({
    is_valid_architecture_request: z.boolean(),
    blueprint_title: z.union([z.string().max(200), z.null()]),
    rejection_message: z.union([z.string().max(8_000), z.null()]),
    breakdown_markdown: z.union([z.string().max(80_000), z.null()]),
    hero_metrics: z.union([heroMetricsSchema, z.null()]),
    workflow_graph: z.union([workflowGraphSchema, z.null()]),
    /** Polite note when consolidating redundant user-requested tools; null if no override. */
    architect_advisory: architectAdvisoryFieldSchema,
  })
  .superRefine((data, ctx) => {
    if (data.is_valid_architecture_request) {
      if (data.hero_metrics === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'hero_metrics is required when the request is valid',
          path: ['hero_metrics'],
        });
      }
      if (data.workflow_graph === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'workflow_graph is required when the request is valid',
          path: ['workflow_graph'],
        });
      } else if (data.workflow_graph.nodes.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'workflow_graph must include at least one node when valid',
          path: ['workflow_graph', 'nodes'],
        });
      }
    } else {
      if (data.hero_metrics !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'hero_metrics must be null when the request is out of scope',
          path: ['hero_metrics'],
        });
      }
      if (data.workflow_graph !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'workflow_graph must be null when the request is out of scope',
          path: ['workflow_graph'],
        });
      }
      if (data.architect_advisory !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'architect_advisory must be null when the request is out of scope',
          path: ['architect_advisory'],
        });
      }
    }
  });

/** ISO-8601 from `new Date().toISOString()` */
const isoTimestamp = z.string().min(20).max(40);

/** Final API `Blueprint` after server enrichment. */
export const blueprintSchema = z
  .object({
    id: z.string().uuid(),
    session_id: z.string().min(1).max(200),
    title: z.string().min(1).max(500),
    input_text: z.string().min(1).max(12_000),
    comfort_level: z.enum(['visual', 'scripter']),
    primary_goal: z.enum(['personal', 'saas']),
    text_result: z.string().max(100_000),
    hero_metrics: z.union([heroMetricsSchema, z.null()]).optional(),
    architect_advisory: z.union([z.string().max(ARCHITECT_ADVISORY_MAX_CHARS), z.null()]).optional(),
    workflow_json: workflowGraphSchema,
    is_starred: z.boolean(),
    is_valid: z.boolean(),
    rejection_message: z.union([z.string().max(8_000), z.null()]),
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  })
  .superRefine((b, ctx) => {
    if (b.is_valid && b.workflow_json.nodes.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Valid blueprints must include at least one workflow node',
        path: ['workflow_json', 'nodes'],
      });
    }
  });

export type TechBlueprintResponseParsed = z.infer<typeof techBlueprintResponseSchema>;
export type BlueprintParsed = z.infer<typeof blueprintSchema>;

/** POST /api/generate body (client form). */
export const generateRequestBodySchema = z.object({
  inputText: z.string().min(1).max(MAX_PROJECT_DESCRIPTION_LENGTH),
  comfortLevel: z.enum(['visual', 'scripter']),
  primaryGoal: z.enum(['personal', 'saas']),
});
