// TypeScript interfaces from json_schema_spec.md

import type { WorkflowDependencySlotId } from './workflow-contract';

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
  /** `default` is accepted for legacy stored graphs; normalize to `process` in the UI. */
  type: 'input' | 'process' | 'output' | 'decision' | 'default';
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
