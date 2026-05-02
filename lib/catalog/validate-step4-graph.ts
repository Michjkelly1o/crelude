import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import { isCatalogStackIdEntry, isStackCustomToolEntry } from '@/lib/schemas/project-plan';
import type { WorkflowGraph } from '@/lib/types';

import { getToolById, resolveToolMention } from './lookup';
import { getStep4LockedCanonicalStack } from './post-generate-alignment';

function resolveMentionToCatalogId(mention: string): string | null {
  const t = getToolById(mention.trim()) ?? resolveToolMention(mention);
  return t?.id ?? null;
}

function normName(s: string): string {
  return s.trim().toLowerCase();
}

function customMultisetKey(name: string): string {
  return `c:${normName(name)}`;
}

/**
 * Validates that all `role: "tool"` nodes in the graph are in the canonical stack.
 * Graph is allowed to have fewer tool nodes than the stack (subset ok).
 */
function validateEntriesAgainstGraph(
  entries: CanonicalStackEntry[],
  graph: WorkflowGraph
): { ok: true } | { ok: false; reason: string } {
  const customNames = new Set(
    entries
      .filter(isStackCustomToolEntry)
      .map((e) => normName(e.name))
  );
  const toolNodes = graph.nodes.filter((n) => n.role === 'tool');

  // Build the allowed set of canonical keys from the stack
  const allowedKeys = new Set<string>();
  for (const e of entries) {
    if (isCatalogStackIdEntry(e)) {
      if (!getToolById(e)) {
        return { ok: false, reason: `Invalid catalog id in stack: ${JSON.stringify(e)}` };
      }
      allowedKeys.add(e);
    } else {
      allowedKeys.add(customMultisetKey(e.name));
    }
  }

  // Every graph tool node label must resolve to something in the allowed stack.
  // The graph is allowed to have FEWER nodes than the stack (node-cap, LLM imprecision after
  // alignment) but must never have nodes that are completely outside the stack.
  const foundKeys = new Set<string>();
  for (const n of toolNodes) {
    const label = n.data.label?.trim() ?? '';
    if (!label) {
      return { ok: false, reason: 'workflow tool node missing data.label' };
    }
    const id = resolveMentionToCatalogId(label);
    const key = id ?? (customNames.has(normName(label)) ? customMultisetKey(label) : null);
    if (!key || !allowedKeys.has(key)) {
      return {
        ok: false,
        reason: `workflow tool label not in stack (catalog or custom): ${JSON.stringify(label)}`,
      };
    }
    foundKeys.add(key);
  }

  // Warn (but do not fail) if some stack tools are absent from the graph
  const missing = [...allowedKeys].filter((k) => !foundKeys.has(k));
  if (missing.length > 0) {
    console.warn('[validate-step4-graph] graph is missing stack tools (subset ok):', missing);
  }

  return { ok: true };
}

function validateScratchpadStringsAgainstGraph(
  step4Strings: string[],
  graph: WorkflowGraph
): { ok: true } | { ok: false; reason: string } {
  const toolNodes = graph.nodes.filter((n) => n.role === 'tool');

  // Build the allowed set from step_4 strings
  const allowedIds = new Set<string>();
  for (const s of step4Strings) {
    const id = resolveMentionToCatalogId(s);
    if (!id) {
      return {
        ok: false,
        reason: `step_4 entry not in product catalog: ${JSON.stringify(s)}`,
      };
    }
    allowedIds.add(id);
  }

  // Every graph tool label must resolve to something in the allowed step_4 set.
  // The graph is allowed to have FEWER nodes (subset ok), but never extra unrecognised ones.
  const foundIds = new Set<string>();
  for (const n of toolNodes) {
    const label = n.data.label?.trim() ?? '';
    if (!label) {
      return { ok: false, reason: 'workflow tool node missing data.label' };
    }
    const id = resolveMentionToCatalogId(label);
    if (!id || !allowedIds.has(id)) {
      return {
        ok: false,
        reason: `workflow tool label not in product catalog (or not in step_4): ${JSON.stringify(label)}`,
      };
    }
    foundIds.add(id);
  }

  // Warn but don't fail if some step_4 tools are absent from the graph
  const missing = [...allowedIds].filter((id) => !foundIds.has(id));
  if (missing.length > 0) {
    console.warn('[validate-step4-graph] scratchpad: graph missing tools (subset ok):', missing);
  }

  return { ok: true };
}

/**
 * When the model marks the request as valid, the locked stack and `role: "tool"` nodes
 * must match. Uses **split pipeline** [CanonicalStackEntry] when `canonicalStack` is set;
 * otherwise `_tool_audit_scratchpad.step_4_locked_canonical_stack` (legacy single-call).
 */
export function validateStep4WorkflowToolAlignment(args: {
  isValid: boolean;
  raw: unknown;
  workflow: WorkflowGraph | null;
  /** Set by split-pipeline: replaces scratchpad for multiset validation (catalog + custom). */
  canonicalStack?: CanonicalStackEntry[] | null;
}): { ok: true } | { ok: false; reason: string } {
  if (!args.isValid) {
    return { ok: true };
  }

  const graph = args.workflow;
  if (!graph?.nodes) {
    return { ok: false, reason: 'valid request missing workflow graph' };
  }

  if (args.canonicalStack && args.canonicalStack.length > 0) {
    return validateEntriesAgainstGraph(args.canonicalStack, graph);
  }

  const step4Strings = getStep4LockedCanonicalStack(args.raw);
  return validateScratchpadStringsAgainstGraph(step4Strings, graph);
}
