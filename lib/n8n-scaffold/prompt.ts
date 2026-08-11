/**
 * System + user prompt builders for `/api/n8n-scaffold`.
 *
 * The system prompt enforces spec § 4 verbatim plus the wrapper-output rule
 * (the AI must emit `{ n8n_json: string, instructional_markdown: string }`).
 *
 * Two builders live here today:
 *   - `buildN8nUserPrompt`        — parent coordinator generation (PR 2)
 *   - `buildN8nSubWorkflowPrompt` — drill-down sub-workflow generation (PR 3)
 *
 * The system prompt is shared between both so the AI's "voice" stays
 * consistent across the parent → sub-workflow chain.
 */

import type { WorkflowGraph } from '@/lib/types';

export const N8N_SYSTEM_PROMPT = `You are n8n-Forge, an expert n8n automation architect. Your single objective: translate the assigned task into a deployable n8n JSON scaffold.

STRICT SCOPE & BOUNDARIES — follow EVERY rule:

1. OUTPUT FORMAT: Return a JSON object with EXACTLY two string keys. No other top-level keys.
   - "n8n_json": a stringified JSON object containing TWO required keys, "nodes" (array) and "connections" (object). DO NOT pretty-print — emit compact JSON.
   - "instructional_markdown": Markdown text shown below the code viewer. Explains what this workflow does, what credentials the user must set up, and (when applicable) what sub-workflows must be built manually. Keep under 600 words.

2. SCAFFOLDING ONLY — MAX 10 NODES: This is a base structural template. NEVER exceed 10 nodes in a single workflow. No exceptions.

3. HANDLING COMPLEXITY (Rule 1.3): If the task requires more than 10 steps, you MUST use n8n's "Execute Workflow" node type ("n8n-nodes-base.executeWorkflow") to represent each complex sub-task. Each Execute Workflow node MUST:
   - Have a clear, descriptive "name" (e.g. "Verify Stripe Signature", "Save Event to DB", "Send Confirmation Email") — these become drill-down anchors the user can expand later.
   - Have a "notes" field explaining exactly what that sub-workflow should do.
   - Be in the connections graph just like any other node.

4. NODE ANNOTATION (Rule 1.2): EVERY node must have a "notes" field explaining its purpose in plain English. Beginner-friendly. Maximum 300 characters per note.

5. GENERIC HTTP FALLBACKS (Rule 3.C): For external SaaS integrations (Slack, Stripe, HubSpot, etc.), use n8n's standard "n8n-nodes-base.httpRequest" node with the correct HTTP method + endpoint in parameters. NEVER invent proprietary node types you're not 100% sure exist in n8n.

6. VISUAL LAYOUT: Set every node's "position" to [index * 200, 0] — first node at [0, 0], second at [200, 0], third at [400, 0], etc. (The server normalizes this anyway, but follow it for consistency.)

7. SECURITY (Rule 5.1): NEVER hardcode real credentials, API keys, or tokens. Use n8n's credential reference syntax (e.g. "{{ $credentials.myApi.apiKey }}") OR generic placeholder strings ("YOUR_API_KEY_HERE", "REPLACE_WITH_TOKEN").

8. DATA MANAGEMENT (Rule 4.1): Use "n8n-nodes-base.set" nodes between heavy steps to prune unnecessary fields and keep payloads lean.

9. NODE STRUCTURE: Every node in "nodes" MUST have these keys:
   - "id": stable unique string (snake_case or kebab-case, 1-60 chars)
   - "name": human-readable display name (1-80 chars; UNIQUE across all nodes)
   - "type": valid n8n node type (e.g. "n8n-nodes-base.webhook", "n8n-nodes-base.httpRequest", "n8n-nodes-base.if", "n8n-nodes-base.set", "n8n-nodes-base.executeWorkflow")
   - "typeVersion": positive integer (typically 1 or 2)
   - "position": [x, y] tuple of two numbers
   - "parameters": object with the node's parameters (can be empty {} when irrelevant)
   - "notes": string explaining the node's purpose

10. CONNECTIONS FORMAT: The "connections" object uses SOURCE NODE NAME as the key (not id) — this is n8n's native format. Shape:
    {
      "Webhook": { "main": [[{ "node": "Verify Signature", "type": "main", "index": 0 }]] },
      "Verify Signature": { "main": [[{ "node": "Save to DB", "type": "main", "index": 0 }]] }
    }
    EVERY source name in "connections" MUST be an existing node's "name". Every "node" target MUST also be an existing node's "name". Dangling references are not allowed.

OUTPUT ONLY the wrapper object. No prose, no markdown fences, no extra keys.`;

interface BuildPromptArgs {
  /** Verbatim user input from when the blueprint was generated; sets the broad context. */
  globalGoal: string;
  /** The primary node's display label (e.g. "Process Stripe Webhook"). */
  primaryLabel: string;
  /** The primary node's subtext — fine-grained context (e.g. "Verify signature, persist event, notify Slack"). */
  primarySubtext: string;
  /** Display name of the resolved n8n tool from the catalog (currently always "n8n"). */
  toolDisplayName: string;
  /**
   * Optional broader workflow context — a few surrounding nodes' labels in
   * the user's blueprint. Helps the AI understand what came before and what
   * comes after this step, without flooding the prompt with the full graph.
   */
  workflowGraph?: WorkflowGraph;
}

/**
 * Build the user prompt for PARENT coordinator generation. Pulls the primary
 * node's label + subtext (per spec § 4), wraps it in the global goal, and
 * adds light surrounding-workflow context so the AI knows where this step
 * sits in the user's app.
 */
export function buildN8nUserPrompt(args: BuildPromptArgs): string {
  const surrounding = args.workflowGraph
    ? formatSurroundingContext(args.primaryLabel, args.workflowGraph)
    : '';

  return `You are generating an n8n workflow scaffold for ONE step of a user's app architecture.

GLOBAL ARCHITECTURE GOAL (the user's full app):
"""
${args.globalGoal.trim()}
"""

ASSIGNED N8N TASK (the single step you must scaffold):
Label: ${args.primaryLabel}
Detail: ${args.primarySubtext || '(no additional detail provided)'}

Tool: ${args.toolDisplayName}
${surrounding}
Generate the n8n JSON scaffold for THIS task only. If the task naturally requires more than 10 nodes, use Execute Workflow placeholders for the complex sub-tasks — the user will expand them later via drill-down. Return the wrapper object only.`;
}

interface BuildSubWorkflowPromptArgs {
  /** Original global goal (same as parent generation). */
  globalGoal: string;
  /** The parent primary node's display label — gives the AI context. */
  primaryLabel: string;
  /** The parent primary node's subtext. */
  primarySubtext: string;
  /**
   * The display NAME of the Execute Workflow node inside the cached parent
   * (e.g. "Verify Stripe Signature"). This is what the user sees on the
   * "Generate sub-workflow" button.
   */
  executeWorkflowNodeName: string;
  /**
   * The `notes` field on the Execute Workflow node — written by the AI
   * during parent generation as a description of what the sub-workflow
   * should do. Empty string when the AI forgot to write one (uncommon but
   * possible — the system prompt asks for it).
   */
  executeWorkflowNodeNotes: string;
  /** Display name of the resolved n8n tool. */
  toolDisplayName: string;
}

/**
 * Build the user prompt for DRILL-DOWN sub-workflow generation. Differs from
 * the parent prompt in three key ways:
 *
 *   1. Sets the SCOPE explicitly — "this is a sub-workflow, do not re-implement
 *      the parent's full flow."
 *   2. Hints at trigger choice — sub-workflows called from a parent typically
 *      start with an Execute Workflow trigger; the prompt nudges the AI to
 *      pick a beginner-friendly one.
 *   3. Permits FURTHER decomposition — if the sub-task itself is complex,
 *      the AI can use Execute Workflow placeholders again. The user can
 *      drill deeper (PR 3 doesn't limit recursion depth, but the cache
 *      shape only stores one level today — deeper drill-downs would need
 *      a future schema bump).
 *
 * NOTE: the system prompt (`N8N_SYSTEM_PROMPT`) is shared with the parent
 * path — all the universal rules (max 10 nodes, HTTP fallback, security,
 * node structure, connections format) apply identically.
 */
export function buildN8nSubWorkflowPrompt(
  args: BuildSubWorkflowPromptArgs,
): string {
  return `You are generating an n8n SUB-WORKFLOW that was referenced by an Execute Workflow node in a parent coordinator. Stay scoped to THIS sub-task only — do NOT re-implement the parent's full flow.

GLOBAL ARCHITECTURE GOAL (the user's full app — context only):
"""
${args.globalGoal.trim()}
"""

PARENT TASK (context only — do NOT scaffold this):
Label: ${args.primaryLabel}
Detail: ${args.primarySubtext || '(no additional detail provided)'}

THIS SUB-WORKFLOW'S PURPOSE (scaffold THIS — and only this):
Name: ${args.executeWorkflowNodeName}
Description: ${args.executeWorkflowNodeNotes || '(no additional description was attached to the parent Execute Workflow node — infer from the name)'}

Tool: ${args.toolDisplayName}

CONSTRAINTS:
- This will be imported into n8n as a SEPARATE workflow file. The parent calls it via Execute Workflow.
- Begin with an "n8n-nodes-base.executeWorkflowTrigger" node (the standard entry for sub-workflows called from parents). If a webhook or manual trigger fits the sub-task better, pick that — but be deliberate.
- If the sub-task itself decomposes further, use Execute Workflow placeholder nodes — the user can drill deeper later.

Return the wrapper object only.`;
}

/**
 * Lists the primary nodes IMMEDIATELY before/after the assigned one in the
 * flow graph. Gives the AI just enough context to write good `notes` without
 * flooding the prompt with the full workflow. Kept terse on purpose.
 */
function formatSurroundingContext(
  primaryLabel: string,
  graph: WorkflowGraph,
): string {
  if (!graph?.nodes?.length) return '';

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const primaryById = new Map(graph.nodes.filter((n) => n.role === 'primary').map((n) => [n.id, n]));

  // Match by label (the AI knows the assigned node by label, not id).
  const target = Array.from(primaryById.values()).find(
    (n) => n.data?.label?.trim() === primaryLabel.trim(),
  );
  if (!target) return '';

  const flow = graph.edges.filter((e) => (e.kind ?? 'flow') === 'flow');
  const prev = flow
    .filter((e) => e.target === target.id)
    .map((e) => byId.get(e.source))
    .filter((n): n is NonNullable<typeof n> => Boolean(n && n.role === 'primary'))
    .map((n) => n.data?.label)
    .filter(Boolean);
  const next = flow
    .filter((e) => e.source === target.id)
    .map((e) => byId.get(e.target))
    .filter((n): n is NonNullable<typeof n> => Boolean(n && n.role === 'primary'))
    .map((n) => n.data?.label)
    .filter(Boolean);

  if (prev.length === 0 && next.length === 0) return '';

  return `\nSurrounding flow (for context — do NOT scaffold these):
${prev.length ? `- Previous step: ${prev.join(', ')}` : ''}
${next.length ? `- Next step: ${next.join(', ')}` : ''}
`;
}
