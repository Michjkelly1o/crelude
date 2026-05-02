/**
 * Live contract for `workflow_graph` (LLM JSON ↔ React Flow).
 * Keep in sync with `BLUEPRINT_JSON_SCHEMA` in `lib/openai.ts` and `WorkflowNode` / `WorkflowEdge` in `lib/types.ts`.
 */

/** Allowed dependency slots (tool → primary). Matches JSON schema `dependency_slot` for `kind: "dependency"`. */
export const WORKFLOW_DEPENDENCY_SLOTS = [
  { id: 'model', label: 'Model', description: 'LLM / chat model provider' },
  { id: 'memory', label: 'Memory', description: 'Conversation memory or session store' },
  { id: 'vector', label: 'Vector', description: 'Embeddings / vector DB / RAG index' },
  { id: 'tool', label: 'Tool', description: 'Tool calls, MCP, external APIs' },
  { id: 'storage', label: 'Storage', description: 'Object storage, buckets, files' },
  { id: 'payment', label: 'Payment', description: 'Billing, Stripe, checkout' },
  { id: 'auth', label: 'Auth', description: 'Authentication / identity' },
  { id: 'integration', label: 'Integration', description: 'Webhooks, third-party sync' },
  { id: 'other', label: 'Other', description: 'Anything else' },
] as const;

export type WorkflowDependencySlotId = (typeof WORKFLOW_DEPENDENCY_SLOTS)[number]['id'];

const HANDLE_BY_SLOT: Record<WorkflowDependencySlotId, string> = {
  model: 'dep-model',
  memory: 'dep-memory',
  vector: 'dep-vector',
  tool: 'dep-tool',
  storage: 'dep-storage',
  payment: 'dep-payment',
  auth: 'dep-auth',
  integration: 'dep-integration',
  other: 'dep-other',
};

/** React Flow bottom handle id for a dependency slot. */
export function dependencySlotToHandleId(
  slot: WorkflowDependencySlotId | string | null | undefined
): string {
  if (slot && slot in HANDLE_BY_SLOT) {
    return HANDLE_BY_SLOT[slot as WorkflowDependencySlotId];
  }
  return HANDLE_BY_SLOT.other;
}

/** Normalize unknown / legacy values to a valid slot id. */
export function normalizeDependencySlot(
  slot: string | null | undefined
): WorkflowDependencySlotId {
  const s = (slot ?? 'other').toLowerCase();
  if (s in HANDLE_BY_SLOT) return s as WorkflowDependencySlotId;
  return 'other';
}

/** Sort key for laying out tools left-to-right under a primary (model first, …). */
export function dependencySlotSortIndex(slot: WorkflowDependencySlotId): number {
  const i = WORKFLOW_DEPENDENCY_SLOTS.findIndex((s) => s.id === slot);
  return i >= 0 ? i : 99;
}

/** Dedupe + stable order for dependency slots on a primary node. */
export function sortDependencySlots(slots: WorkflowDependencySlotId[]): WorkflowDependencySlotId[] {
  return [...new Set(slots)].sort((a, b) => dependencySlotSortIndex(a) - dependencySlotSortIndex(b));
}

/** JSON Schema enum array for OpenAI structured outputs (dependency edges only; flow uses null). */
export const WORKFLOW_DEPENDENCY_SLOT_JSON_ENUM = [
  'model',
  'memory',
  'vector',
  'tool',
  'storage',
  'payment',
  'auth',
  'integration',
  'other',
] as const;
