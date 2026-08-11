/**
 * Shared response shapes between `/api/n8n-scaffold` (server) and the modal
 * (client). The server schemas in `lib/n8n-scaffold/schemas.ts` are the
 * source of truth for the cache entries; this file just re-exports the
 * union of response payloads so the client doesn't have to import a Zod
 * schema purely for its inferred type.
 *
 * Keep this thin — adding behavior here would create a fork from the
 * server-side validation contract.
 */

import type { N8nScaffoldEntry, ParsedN8nWorkflow } from '@/lib/n8n-scaffold/schemas';

/** Successful response when the request omitted `sub_workflow_id`. */
export interface N8nScaffoldParentResponse {
  kind: 'parent';
  /** The parent coordinator scaffold. */
  scaffold: N8nScaffoldEntry;
  /**
   * Map of executeWorkflow node id → previously-cached sub-workflow entry.
   * Populated when the user has drilled into sub-workflows on a prior
   * visit (or after a parent regen that preserved them). Empty on a
   * truly fresh blueprint.
   */
  sub_workflows: Record<string, N8nScaffoldEntry>;
  cached: boolean;
}

/** Successful response when the request included `sub_workflow_id`. */
export interface N8nScaffoldSubWorkflowResponse {
  kind: 'sub_workflow';
  sub_workflow_id: string;
  scaffold: N8nScaffoldEntry;
  cached: boolean;
}

export type N8nScaffoldResponse =
  | N8nScaffoldParentResponse
  | N8nScaffoldSubWorkflowResponse;

/**
 * The shape of one Execute Workflow ANCHOR derived from a parent scaffold.
 * Used by the modal to render "Generate sub-workflow" buttons.
 *
 * These come straight out of `parent.n8n_json.nodes.filter(n => n.type ===
 * 'n8n-nodes-base.executeWorkflow')` — the modal does the derivation
 * client-side so callers don't have to.
 */
export interface ExecuteWorkflowAnchor {
  /** The Execute Workflow node's `id` (becomes the `sub_workflow_id` server-side). */
  id: string;
  /** Display name from the parent (e.g. "Verify Stripe Signature"). */
  name: string;
  /** Optional notes written by the AI describing what the sub-workflow does. */
  notes?: string;
}

export const N8N_EXECUTE_WORKFLOW_TYPE = 'n8n-nodes-base.executeWorkflow' as const;

/** Derive the Execute Workflow anchors from a parent scaffold's parsed JSON. */
export function executeWorkflowAnchorsFromParent(
  parsed: ParsedN8nWorkflow,
): ExecuteWorkflowAnchor[] {
  return parsed.nodes
    .filter((n) => n.type === N8N_EXECUTE_WORKFLOW_TYPE)
    .map((n) => ({ id: n.id, name: n.name, notes: n.notes }));
}
