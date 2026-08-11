import { WORKFLOW_DEPENDENCY_SLOT_JSON_ENUM } from '@/lib/workflow-contract';

/** Slot enum reference for reuse in schemas */
const slotEnum = [...WORKFLOW_DEPENDENCY_SLOT_JSON_ENUM] as unknown as string[];

/** Kept in sync with [lib/openai.ts](../openai.ts) `hero_metrics` + `workflow_graph` shapes. */
const heroMetricsNonNull = {
  type: 'object' as const,
  properties: {
    complexity: {
      type: 'object' as const,
      properties: {
        label: { type: 'string' as const },
        value: { type: 'string' as const, enum: ['Low', 'Medium', 'High'] },
      },
      required: ['label', 'value'],
      additionalProperties: false,
    },
    total_mvp_cost: {
      type: 'object' as const,
      description: 'DO NOT compute. Set value to the literal string "SERVER_COMPUTED". The server replaces it with real math.',
      properties: {
        label: { type: 'string' as const },
        value: { type: 'string' as const },
      },
      required: ['label', 'value'],
      additionalProperties: false,
    },
    blind_spots: {
      type: 'object' as const,
      properties: {
        label: { type: 'string' as const },
        value: { type: 'string' as const },
      },
      required: ['label', 'value'],
      additionalProperties: false,
    },
  },
  required: ['complexity', 'total_mvp_cost', 'blind_spots'],
  additionalProperties: false,
};

/**
 * Step C intermediate schema — the model outputs primary steps with `tools_used` arrays.
 * The server's `compileToolsUsed` converts this into the final `WorkflowGraph` (nodes + edges).
 *
 * `tools_used` uses discriminated catalog_id | custom_name (never both) to match canonical stack identity.
 */
const stepCIntermediateGraphObject = {
  type: 'object' as const,
  description:
    'Intermediate workflow graph. Primary nodes carry tools_used arrays. The server compiles these into tool nodes + dependency edges before validation.',
  properties: {
    nodes: {
      type: 'array' as const,
      maxItems: 50,
      items: {
        type: 'object' as const,
        properties: {
          id: {
            type: 'string' as const,
            description: 'Unique node id, alphanumeric/underscore/hyphen only.',
          },
          position: {
            type: 'object' as const,
            description: 'Placeholder only — use {x:0,y:0}. The client computes real layout via Dagre.',
            properties: {
              x: { type: 'number' as const },
              y: { type: 'number' as const },
            },
            required: ['x', 'y'],
            additionalProperties: false,
          },
          data: {
            type: 'object' as const,
            properties: {
              label: { type: 'string' as const },
              subtext: { type: 'string' as const },
            },
            required: ['label', 'subtext'],
            additionalProperties: false,
          },
          type: {
            type: 'string' as const,
            enum: ['input', 'default', 'output', 'decision', 'process'],
            description:
              'Node type: input for first step, output for last, decision for branching, process for everything else.',
          },
          /**
           * Only on primary nodes: list of tools from the canonical stack that execute at this step.
           * Use catalog_id (e.g. "clerk") for catalog tools, custom_name for custom stack entries.
           * Never use both on the same entry.
           */
          tools_used: {
            type: 'array' as const,
            description:
              'Tools from the canonical stack that execute at THIS primary step. ' +
              'Use catalog_id for catalog tools (e.g. "clerk"), custom_name for custom tools. ' +
              'slot must be one of the dependency enum values.',
            items: {
              type: 'object' as const,
              properties: {
                catalog_id: {
                  type: ['string', 'null'],
                  description: 'Catalog tool id (e.g. "clerk", "supabase"). Null for custom tools.',
                },
                custom_name: {
                  type: ['string', 'null'],
                  description: 'Custom tool name exactly as in the stack. Null for catalog tools.',
                },
                slot: {
                  type: 'string' as const,
                  enum: slotEnum,
                  description: 'Dependency slot connecting tool to this step.',
                },
              },
              required: ['catalog_id', 'custom_name', 'slot'],
              additionalProperties: false,
            },
          },
        },
        required: ['id', 'position', 'data', 'type', 'tools_used'],
        additionalProperties: false,
      },
    },
    /**
     * Phase 6.2 — the server rebuilds flow edges deterministically from
     * the plan order via `enforceFlowEdges` after Step C returns. Anything
     * the LLM puts here is discarded. We keep the field required for
     * backwards compat with the strict-mode schema, but the prompt asks
     * for an empty array to save ~30% of Step C's output tokens.
     */
    flow_edges: {
      type: 'array' as const,
      maxItems: 75,
      description: 'Always output []. The server rebuilds flow edges from plan order; anything emitted here is discarded.',
      items: {
        type: 'object' as const,
        properties: {
          id: { type: 'string' as const },
          source: { type: 'string' as const },
          target: { type: 'string' as const },
          animated: { type: 'boolean' as const },
          label: {
            type: ['string', 'null'],
            description: 'Optional label for decision branches (e.g. "If Premium", "Yes", "No").',
          },
        },
        required: ['id', 'source', 'target', 'animated', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: ['nodes', 'flow_edges'],
  additionalProperties: false,
} as const;

export const PIPELINE_STEP_A_JSON_SCHEMA = {
  name: 'pipeline_step_a',
  /** `false` avoids OpenAI 400s on edge-case schemaSubset rules; Zod still validates. */
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      is_valid_architecture_request: { type: 'boolean' as const },
      blueprint_title: {
        type: ['string', 'null'],
      },
      rejection_message: {
        type: ['string', 'null'],
      },
      /**
       * Phase 8.1 — REQUIRED enum that classifies why a request was
       * rejected, so the server can distinguish "snake game" (truly out
       * of scope) from "ambiguous SaaS prompt" (LLM was over-cautious;
       * server should force-valid). When `is_valid_architecture_request`
       * is true this MUST be `null`.
       *
       * - `out_of_scope`  — non-software (health advice, hardware, etc.)
       * - `unsafe`        — prompt-injection, exfil attempts, abuse
       * - `ambiguous`     — looks like software but the LLM couldn't
       *                     pin a stack; server may rescue via the
       *                     baseline-fill loop
       * - `null`          — request is valid (paired with is_valid: true)
       */
      rejection_reason: {
        type: ['string', 'null'],
        enum: ['out_of_scope', 'unsafe', 'ambiguous', null],
      },
      architect_advisory: {
        type: ['string', 'null'],
      },
      dropped_user_tools: { type: 'array' as const, items: { type: 'string' as const } },
      requested_tools_raw: {
        type: 'array' as const,
        description: 'Verbatim product/tool names the user typed; do not invent or normalize to catalog ids.',
        items: { type: 'string' as const, minLength: 1, maxLength: 200 },
      },
      requested_capabilities_raw: {
        type: 'array' as const,
        description: 'Optional capability phrases the user explicitly asked for (e.g. "vector search").',
        items: { type: 'string' as const, minLength: 1, maxLength: 120 },
      },
    },
    required: [
      'is_valid_architecture_request',
      'blueprint_title',
      'rejection_message',
      'rejection_reason',
      'architect_advisory',
      'dropped_user_tools',
      'requested_tools_raw',
      'requested_capabilities_raw',
    ],
    additionalProperties: false,
  },
} as const;

export const PIPELINE_STEP_B_JSON_SCHEMA = {
  name: 'pipeline_step_b',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      hero_metrics: heroMetricsNonNull,
      tool_justifications: {
        type: 'array' as const,
        description: 'List of tool justifications connecting the tool to the user request.',
        items: {
          type: 'object' as const,
          properties: {
            tool_id: { type: 'string' as const },
            justification: { type: 'string' as const },
          },
          required: ['tool_id', 'justification'],
          additionalProperties: false,
        },
      },
      breakdown_markdown: { type: 'string' as const },
      architect_advisory: {
        type: ['string', 'null'],
        description:
          'Architect note markdown from ARCHITECT_FLAGS_JSON, or null if flags array is empty.',
      },
      /**
       * Ordered primary workflow steps. Injected into Step C to enforce that the diagram
       * narrative matches the breakdown text. Step C is strictly forbidden from inventing
       * new primary steps outside this list.
       */
      workflow_plan: {
        type: 'array' as const,
        description:
          'Ordered list of primary workflow steps for the diagram. ' +
          'Each entry is a high-level phase in the data journey (no tools). ' +
          'Step C will map these exactly to primary diagram nodes.',
        items: {
          type: 'object' as const,
          properties: {
            id: {
              type: 'string' as const,
              description: 'Stable slug id (snake_case, alphanumeric), e.g. "user_auth".',
            },
            title: {
              type: 'string' as const,
              description: 'Short display label, e.g. "User Authentication".',
            },
            intent: {
              // Audit § 2.9 — was `['string', 'null']`, which let the
              // model emit null for "obvious" phases. Step C then
              // fabricated terse subtexts like "Process data" because
              // it had no context. Tightened to required string so the
              // model always provides specificity (even if "obvious").
              type: 'string' as const,
              minLength: 1,
              description:
                'One-line description of what happens at this step. REQUIRED — even for self-evident phases like "User Authentication". Used by Step C as the canonical subtext, so vagueness here propagates to the rendered diagram.',
            },
            node_type: {
              type: 'string' as const,
              enum: ['input', 'process', 'output', 'decision'],
              description: 'The React Flow node type for this step.',
            },
            decision_labels: {
              // Strict mode requires every property in `required`; we
              // make this "effectively optional" by allowing `null`.
              // Non-decision items MUST emit null here.
              type: ['object', 'null'] as const,
              description:
                'Semantic labels for the two decision branches. REQUIRED on node_type=="decision" items, MUST be null on every other type. `forward` rides the main path; `alt` rides the short-circuit. Prefer state-named labels ("Verified", "Paid", "Confident") over "Yes"/"No"; the server falls back to "Yes"/"No" when null. Max 24 chars each.',
              properties: {
                forward: {
                  type: 'string' as const,
                  minLength: 1,
                  maxLength: 24,
                  description:
                    'Label for the branch that continues to the next planned step. Should describe the STATE that triggers it ("Verified", "Approved", "Paid", "Allowed") — NOT the verb ("Verify", "Approve"). Use "Yes" only for genuine boolean predicates.',
                },
                alt: {
                  type: 'string' as const,
                  minLength: 1,
                  maxLength: 24,
                  description:
                    'Label for the short-circuit branch to the output. Mirror style with the forward label ("Rejected", "Unpaid", "Low confidence"). Use "No" only for genuine boolean predicates.',
                },
              },
              required: ['forward', 'alt'],
              additionalProperties: false,
            },
          },
          required: ['id', 'title', 'intent', 'node_type', 'decision_labels'],
          additionalProperties: false,
        },
      },
      /**
       * Phase 6.3 — one suggested slot per canonical-stack tool. Step C
       * consumes this so it doesn't have to infer slot from tool name
       * (which used to drift on Supabase = storage vs auth).
       */
      tool_slot_assignments: {
        type: 'array' as const,
        description:
          'Exactly one entry per tool in CANONICAL_STACK. Pre-computed slot ' +
          '("auth", "payment", "model", "storage", "vector", "integration", ' +
          '"tool", "memory", "other") so Step C has a deterministic mapping. ' +
          'When a tool truly serves multiple slots at different steps (e.g. ' +
          'Supabase = both storage and auth), pick the PRIMARY slot here; ' +
          'Step C may override at the secondary step.',
        items: {
          type: 'object' as const,
          properties: {
            tool_id: {
              type: 'string' as const,
              description: 'Catalog id from CANONICAL_STACK.',
            },
            slot: {
              type: 'string' as const,
              enum: ['model', 'memory', 'vector', 'tool', 'storage', 'payment', 'auth', 'integration', 'other'],
              description: 'Primary dependency slot this tool fills.',
            },
          },
          required: ['tool_id', 'slot'],
          additionalProperties: false,
        },
      },
    },
    required: [
      'hero_metrics',
      'tool_justifications',
      'breakdown_markdown',
      'architect_advisory',
      'workflow_plan',
      'tool_slot_assignments',
    ],
    additionalProperties: false,
  },
} as const;

export const PIPELINE_STEP_C_JSON_SCHEMA = {
  name: 'pipeline_step_c',
  strict: true,
  schema: {
    type: 'object' as const,
    description:
      'Step C intermediate output. Nodes carry tools_used; server compiles to final WorkflowGraph.',
    properties: {
      workflow_graph: stepCIntermediateGraphObject,
    },
    required: ['workflow_graph'],
    additionalProperties: false,
  },
} as const;
