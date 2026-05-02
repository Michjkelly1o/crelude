import type { WorkflowGraph } from '@/lib/types';

import { getToolById, resolveToolMention } from './lookup';
import type { CatalogTool } from './types';

/**
 * Read `step_4_locked_canonical_stack` from the raw model JSON (Zod does not
 * strip unknown top-level keys when using safeParse, but we keep this separate
 * so the shape stays loose and tolerant of minor API drift).
 */
export function getStep4LockedCanonicalStack(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object') return [];
  const pad = (raw as Record<string, unknown>)._tool_audit_scratchpad;
  if (!pad || typeof pad !== 'object') return [];
  const stack = (pad as Record<string, unknown>).step_4_locked_canonical_stack;
  if (!Array.isArray(stack)) return [];
  return stack
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((s) => s.trim())
    .filter((s) => s.toLowerCase() !== 'none');
}

export function getWorkflowToolNodeLabels(graph: WorkflowGraph | null | undefined): string[] {
  if (!graph?.nodes?.length) return [];
  return graph.nodes
    .filter((n) => n.role === 'tool')
    .map((n) => n.data.label?.trim() ?? '')
    .filter(Boolean);
}

export type ResolvedMention = { raw: string; tool: CatalogTool } | { raw: string; unknown: true };

function resolveMentionLine(raw: string): ResolvedMention {
  const t = getToolById(raw.trim()) ?? resolveToolMention(raw);
  if (t) return { raw, tool: t };
  return { raw, unknown: true };
}

/**
 * Post-generate **observability** only: resolve stack + diagram tool labels to the
 * [catalog](data.ts) and log unknowns. Does not mutate the blueprint.
 */
export function logCatalogPostGenerateAlignment(args: {
  step4Mentions: string[];
  workflowToolLabels: string[];
}): void {
  const { step4Mentions, workflowToolLabels } = args;
  const step4Resolved: ResolvedMention[] = step4Mentions.map((raw) => resolveMentionLine(raw));
  const toolNodesResolved: ResolvedMention[] = workflowToolLabels.map((raw) =>
    resolveMentionLine(raw)
  );

  const unknownStep4 = step4Resolved.filter((r) => 'unknown' in r && r.unknown).map((r) => r.raw);
  const unknownTools = toolNodesResolved.filter((r) => 'unknown' in r && r.unknown).map((r) => r.raw);

  const step4Ids = new Set(
    step4Resolved.filter((r): r is { raw: string; tool: CatalogTool } => 'tool' in r).map((r) => r.tool.id)
  );
  const graphIds = new Set(
    toolNodesResolved
      .filter((r): r is { raw: string; tool: CatalogTool } => 'tool' in r)
      .map((r) => r.tool.id)
  );
  const inGraphNotStep4 = [...graphIds].filter((id) => !step4Ids.has(id));
  const inStep4NotGraph = [...step4Ids].filter((id) => !graphIds.has(id));

  const payload = {
    step4Count: step4Mentions.length,
    step4Unknown: unknownStep4,
    workflowToolNodeCount: workflowToolLabels.length,
    workflowToolUnknown: unknownTools,
    catalogIdMismatch: {
      inWorkflowGraphNotInStep4: inGraphNotStep4,
      inStep4NotInWorkflowGraph: inStep4NotGraph,
    },
  };

  if (
    unknownStep4.length > 0 ||
    unknownTools.length > 0 ||
    inGraphNotStep4.length > 0 ||
    inStep4NotGraph.length > 0
  ) {
    console.warn('[/api/generate] [catalog] alignment issues', payload);
  }
}
