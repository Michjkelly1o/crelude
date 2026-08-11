// TypeScript interfaces from json_schema_spec.md

import type { WorkflowDependencySlotId } from './workflow-contract';
import type { CanonicalStackEntry } from './schemas/project-plan';

/** Hero summary metrics for the Executive Blueprint (structured JSON; UI renders metric cards). */
export interface HeroMetrics {
  /** Architecture / workflow complexity — value must be exactly Low, Medium, or High. */
  complexity: {
    /** Very short label, e.g. "Complexity" */
    label: string;
    value: 'Low' | 'Medium' | 'High';
  };
  /** Estimated one-time cost to reach launch / MVP. */
  total_mvp_cost: {
    /** Very short label, e.g. "To launch" */
    label: string;
    /** Punchy string, e.g. "~$75 to Launch" */
    value: string;
  };
  /** Must match the number of bullets in ## Technical Blind Spots. */
  blind_spots: {
    /** Very short label, e.g. "Blind spots" */
    label: string;
    /** Punchy display, e.g. "3" */
    value: string;
  };
}

// The master response object returned by the LLM
export interface TechBlueprintResponse {
  is_valid_architecture_request: boolean;
  /** Short generated title (e.g. "AI Resume Roast SaaS"). Null when request is invalid. */
  blueprint_title: string | null;
  rejection_message: string | null;
  breakdown_markdown: string | null;
  /** Null when request is invalid. Required when valid (paired with breakdown + workflow). */
  hero_metrics: HeroMetrics | null;
  workflow_graph: WorkflowGraph | null;
  /**
   * When the architect consolidates redundant user-requested tools, a short polite explanation.
   * Null if the user's tool choices were kept as-is or needed no override.
   */
  architect_advisory: string | null;
}

// The container for the React Flow data
export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

// React Flow Node Structure
export interface WorkflowNode {
  id: string;
  position: { x: number; y: number };
  data: { label: string; subtext?: string };
  /**
   * `default` is accepted for legacy stored graphs; normalize to `process` in the UI.
   * `database_schema` is a synthetic node injected client-side when the blueprint's
   * canonical_stack contains a database tool. It is NOT produced by the LLM and
   * is NOT laid out by ELK — see WorkflowDiagram for the injection logic.
   */
  type: 'input' | 'process' | 'output' | 'decision' | 'default' | 'database_schema';
  /**
   * `primary` = main workflow step (execution order). `tool` = technology that powers a step (shown below the primary, connected with a dashed edge).
   * Omitted in legacy graphs → treated as primary.
   */
  role?: 'primary' | 'tool';
}

// React Flow Edge Structure
export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  animated?: boolean;
  label?: string | null;
  /**
   * `flow` = main sequence between primary nodes. `dependency` = tool → primary (dashed, no label).
   * Omitted in legacy graphs → treated as flow.
   */
  kind?: 'flow' | 'dependency';
  /**
   * For `kind: "dependency"`: which input slot on the primary node (Model, Memory, Vector, …).
   * For `kind: "flow"`: must be `null`. Omitted on legacy graphs → treated as `null` for flow, `other` for dependency.
   */
  dependency_slot?: WorkflowDependencySlotId | null;
}

/** Semantic slot on the primary node (re-export for consumers). */
export type { WorkflowDependencySlotId as WorkflowDependencySlot } from './workflow-contract';

/**
 * A historical snapshot of a blueprint's generated content. The top-level
 * blueprint row always mirrors `versions[current_version_index]` for fast
 * sidebar/list reads — versions live in a JSONB column on the parent row.
 *
 * Fields included here are the ones that CHANGE between regenerations:
 * input prompt, generated text, hero metrics, workflow graph, advisory note,
 * derived requires_database flag, canonical_stack at gen-time, and the
 * per-tool schema cache. Fields that stay constant across versions
 * (title, comfort_level, primary_goal, is_starred, id, user_id) live ONLY at
 * the parent level, not duplicated per version.
 */
export interface BlueprintVersion {
  /** Per-version uuid; stable across renames/promotions. */
  id: string;
  /**
   * User-set version name. When null, the UI renders the default format
   * `"<Date>, <Time> · v<N>"` from `created_at` + the version's position in
   * the array. Stored as null (not the formatted string) so re-rendering
   * with a different locale stays cheap.
   */
  name: string | null;
  /** ISO timestamp at version-creation time. */
  created_at: string;
  // ── per-version snapshot ────────────────────────────────────────────────
  input_text: string;
  text_result: string;
  hero_metrics: HeroMetrics | null;
  architect_advisory: string | null;
  workflow_json: WorkflowGraph;
  requires_database: boolean;
  canonical_stack: CanonicalStackEntry[];
  /** Per-tool L2 cache snapshot frozen at this version's lifetime. */
  database_schema_cache: Record<string, unknown> | null;
  /**
   * Per-primary-node L2 cache for the Automated n8n Workflow Scaffolding
   * feature. Keyed by primary node id; each entry stores the parent
   * coordinator plus a map of drill-down sub-workflows. Null on fresh
   * versions and on legacy rows; populated lazily by `/api/n8n-scaffold`.
   *
   * Shape (validated by `lib/n8n-scaffold/schemas.ts` once Tier 7.5 ships):
   *   {
   *     [primaryNodeId]: {
   *       parent: { n8n_json, instructional_markdown, generated_at },
   *       sub_workflows: {
   *         [executeWorkflowNodeId]: {
   *           n8n_json, instructional_markdown, generated_at
   *         }
   *       }
   *     }
   *   }
   */
  n8n_workflows_cache: Record<string, unknown> | null;
  is_valid: boolean;
  rejection_message: string | null;
}

// Database model for stored blueprints
export interface Blueprint {
  id: string;
  session_id: string;
  title: string;
  input_text: string;
  comfort_level: string;
  primary_goal: string;
  text_result: string;
  /** Present on new generations; omitted on older saved blueprints. */
  hero_metrics?: HeroMetrics | null;
  /** Shown below hero metrics when the architect consolidated redundant tools. */
  architect_advisory?: string | null;
  workflow_json: WorkflowGraph;
  is_starred: boolean;
  is_valid: boolean;
  rejection_message: string | null;
  /**
   * Precomputed flag for the Database Schema Generation feature.
   * Derived server-side at generate time from canonical_stack: true iff at
   * least one tool in the stack carries a `schema-sql`/`schema-nosql`/
   * `schema-custom` capability tag. Blueprints generated BEFORE this feature
   * shipped have `undefined` here — treat as `false` in the UI.
   * See `lib/catalog/database-schema-capabilities.ts` for the derivation.
   */
  requires_database?: boolean;
  /**
   * The canonical_stack as resolved by Step A of the pipeline — frozen for
   * the lifetime of the blueprint. Persisted so downstream features (DB
   * schema generation, Recommended Stack rendering, etc.) can read the
   * authoritative stack without re-walking workflow_json tool labels.
   * Blueprints generated BEFORE this column existed have `undefined` here;
   * they fall back to legacy reconstruction paths in the relevant features.
   */
  canonical_stack?: CanonicalStackEntry[];
  /**
   * Which entry in the versions array is "current" — i.e. matches the
   * top-level snapshot fields. The home page can render without any version
   * awareness; opening the panel and clicking another version triggers a
   * fetch of that version's full payload from the versions endpoint.
   * Defaults to 0 for legacy blueprints.
   */
  current_version_index?: number;
  /**
   * Phase 8.3 — monotonically-increasing counter bumped by the Postgres
   * `BEFORE UPDATE` trigger on every mutation. Clients that want
   * multi-tab safety read this value, hold it across an edit, and pass
   * it back in `expected_mutation_version` on the next write. The
   * mutation route adds `.eq('mutation_version', expected)` to its
   * update so a stale write returns 409.
   *
   * Optional in the interface: blueprints created BEFORE the column
   * migration (Phase 8.3 SQL) won't have it on first read. Always
   * present once any mutation runs after the trigger ships.
   */
  mutation_version?: number;
  /**
   * Public-share fields (audit 2026-07-01). When `is_public` is true the
   * blueprint is readable at `/shared/{share_slug}` by anonymous users.
   * The DB has a CHECK constraint: `is_public = true` requires
   * `share_slug != null`. Optional in the interface because rows
   * created BEFORE the migration ran carry `undefined` here — treat
   * undefined as false in the UI.
   *
   * See `supabase/migration_public_share.sql`.
   */
  is_public?: boolean;
  share_slug?: string | null;
  share_created_at?: string | null;
  created_at: string;
  updated_at: string;
}

// Input form values
export interface BlueprintFormValues {
  inputText: string;
  comfortLevel: 'visual' | 'scripter';
  primaryGoal: 'personal' | 'saas';
}

// App state
export type AppState =
  | { view: 'home' }
  | { view: 'loading'; formValues: BlueprintFormValues }
  | { view: 'result'; blueprint: Blueprint; formValues: BlueprintFormValues };
