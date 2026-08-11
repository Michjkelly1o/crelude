/**
 * Server-side helper for the Automated n8n Workflow Scaffolding feature.
 *
 * The catalog tags the n8n entry with `capabilities: ["export-n8n-json", ...]`.
 * A blueprint primary node "has n8n scaffolding" when one of its dependency
 * edges points back to a tool whose catalog entry carries this exact tag.
 *
 * Why exact-string match: tags like `workflow-builder` and
 * `export-n8n-json` are both in the n8n entry today. A `.startsWith('export-')`
 * or `.includes('workflow')` check would scoop up unrelated tools (e.g. a
 * future Make.com entry might carry `workflow-builder` too without supporting
 * the n8n JSON export at all). Exact-tag match keeps the feature surface
 * pinned to tools we've explicitly opted in.
 *
 * Mirrors the structure of `lib/catalog/database-schema-capabilities.ts` so
 * both feature helpers age together.
 */

import { getToolById, resolveToolMention } from '@/lib/catalog/lookup';
import type { CatalogTool } from '@/lib/catalog/types';
import type { WorkflowGraph, WorkflowNode } from '@/lib/types';

/** The single catalog capability tag we look for. */
export const N8N_CAPABILITY_TAG = 'export-n8n-json' as const;

/** Boolean check on a catalog id. Returns false for unknown ids. */
export function hasN8nCapability(toolId: string): boolean {
  const tool = getToolById(toolId);
  return tool?.capabilities?.includes(N8N_CAPABILITY_TAG) ?? false;
}

/**
 * Try to resolve a graph tool node to its catalog entry. The graph stores
 * tools by their human-readable label (e.g. `"n8n"`, `"n8n.io"`) rather than
 * by catalog id, so we walk the same lookup pipeline the rest of the app uses:
 * id match → alias match → display-name match.
 *
 * Returns null when the tool label can't be resolved (legacy graphs with
 * misspelled labels, custom user-typed tools, etc.).
 */
function resolveToolNode(toolNode: WorkflowNode): CatalogTool | null {
  const label = toolNode.data?.label?.trim();
  if (!label) return null;
  // `getToolById` first because most graphs we generate use the catalog id
  // directly; `resolveToolMention` covers the alias / display-name paths.
  return getToolById(label) ?? resolveToolMention(label);
}

/**
 * Walks the graph and returns the set of primary-node ids that have AT LEAST
 * ONE dependency edge from a tool node whose catalog entry carries the n8n
 * capability tag.
 *
 * Computed once per `graph` change in `WorkflowDiagram` (memoized at the call
 * site) so the React Flow render path stays cheap.
 *
 * Empty set when the graph has no nodes, no dependency edges, or no n8n tool
 * in any dependency position. That's the v1 behavior the UI relies on to
 * decide whether to render the lightning badge.
 */
export function primaryNodesWithN8n(graph: WorkflowGraph): Set<string> {
  const out = new Set<string>();
  if (!graph?.nodes || !graph?.edges) return out;

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  for (const edge of graph.edges) {
    // Only dependency edges represent "tool → primary" relationships. Flow
    // edges are sequence arrows between primaries and have nothing to do
    // with the tool stack.
    if (edge.kind !== 'dependency') continue;

    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    if (source.role !== 'tool' || target.role !== 'primary') continue;

    const tool = resolveToolNode(source);
    if (!tool || !tool.capabilities?.includes(N8N_CAPABILITY_TAG)) continue;

    out.add(target.id);
  }

  return out;
}

/**
 * For a SPECIFIC primary node id, return the catalog entry of its n8n
 * dependency (the first one in dependency-edge order). Returns null if the
 * primary has no n8n dep.
 *
 * Used by the modal header to display `"n8n Scaffold for: <primary label>"`
 * and by the route handler to enrich the OpenAI prompt with the tool's
 * pretty display name.
 *
 * "First in dependency order" matters when a future feature lets a primary
 * depend on multiple automation tools — we'd surface them in stable order.
 * For v1 only one workflow-automation tool is supported, so this is purely
 * forward-compat.
 */
export function getN8nToolForPrimary(
  primaryId: string,
  graph: WorkflowGraph,
): { toolId: string; toolDisplayName: string } | null {
  if (!graph?.nodes || !graph?.edges) return null;
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  for (const edge of graph.edges) {
    if (edge.kind !== 'dependency') continue;
    if (edge.target !== primaryId) continue;
    const source = byId.get(edge.source);
    if (!source || source.role !== 'tool') continue;

    const tool = resolveToolNode(source);
    if (!tool || !tool.capabilities?.includes(N8N_CAPABILITY_TAG)) continue;

    return { toolId: tool.id, toolDisplayName: tool.displayName };
  }
  return null;
}
