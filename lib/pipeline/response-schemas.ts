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
                  anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
                  description: 'Catalog tool id (e.g. "clerk", "supabase"). Null for custom tools.',
                },
                custom_name: {
                  anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
                  description: 'Custom tool name exactly as in the stack. Null for catalog tools.',
                },
                slot: {
                  type: 'string' as const,
                  enum: slotEnum,
                  description: 'Dependency slot connecting tool to this step.',
                },
              },
              required: ['slot'],
              additionalProperties: false,
            },
          },
        },
        required: ['id', 'position', 'data', 'type', 'tools_used'],
        additionalProperties: false,
      },
    },
    /** Flow edges between primary nodes only (primary → primary). Tool dependency edges are compiled server-side from tools_used. */
    flow_edges: {
      type: 'array' as const,
      maxItems: 75,
      description: 'Flow edges between primary nodes only (primary → primary). Do NOT include tool edges here.',
      items: {
        type: 'object' as const,
        properties: {
          id: { type: 'string' as const },
          source: { type: 'string' as const },
          target: { type: 'string' as const },
          animated: { type: 'boolean' as const },
          label: {
            anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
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
  strict: false,
  schema: {
    type: 'object' as const,
    properties: {
      is_valid_architecture_request: { type: 'boolean' as const },
      blueprint_title: {
        anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
      },
      rejection_message: {
        anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
      },
      architect_advisory: {
        anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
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
  strict: false,
  schema: {
    type: 'object' as const,
    properties: {
      hero_metrics: heroMetricsNonNull,
      tool_justifications: {
        type: 'object' as const,
        description: 'Map of tool-id → 1-2 sentence contextual justification connecting the tool to the user request.',
        additionalProperties: { type: 'string' as const },
      },
      breakdown_markdown: { type: 'string' as const },
      architect_advisory: {
        anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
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
              anyOf: [{ type: 'string' as const }, { type: 'null' as const }],
              description: 'Optional one-line description of what happens at this step.',
            },
            node_type: {
              type: 'string' as const,
              enum: ['input', 'process', 'output', 'decision'],
              description: 'The React Flow node type for this step.',
            },
          },
          required: ['id', 'title', 'intent', 'node_type'],
          additionalProperties: false,
        },
      },
    },
    required: ['hero_metrics', 'tool_justifications', 'breakdown_markdown', 'architect_advisory', 'workflow_plan'],
    additionalProperties: false,
  },
} as const;

export const PIPELINE_STEP_C_JSON_SCHEMA = {
  name: 'pipeline_step_c',
  strict: false,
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
