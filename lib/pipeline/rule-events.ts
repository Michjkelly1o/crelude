/**
 * Typed architect rule outcomes — single source for notes, invariants, and grounded Step B polish.
 */
import { getToolById } from '@/lib/catalog/lookup';

const dn = (id: string) => getToolById(id)?.displayName ?? id;
export type ArchitectRuleEventType =
  | 'infra_added'
  | 'compat_fix'
  | 'cost_swap'
  | 'deduplicated'
  | 'unsupported_omitted';

export type ArchitectRuleEvent = {
  type: ArchitectRuleEventType;
  trigger: string;
  beforeTools: string[];
  afterTools: string[];
  addedTools: string[];
  removedTools: string[];
  reasonCode: string;
  reasonHuman: string;
  alternativesConsidered?: string[];
};

/** Compact flags for logs / legacy consumers (deterministic, derived from events). */
export function legacyFlagsFromEvents(events: ArchitectRuleEvent[]): string[] {
  return events.map((e) => {
    switch (e.type) {
      case 'deduplicated': {
        const kept = e.afterTools.map((id) => dn(id)).join(', ');
        const omitted = e.removedTools.map((id) => dn(id)).join(', ');
        return `DEDUPLICATED: Kept: ${kept}. Omitted: ${omitted}.`;
      }
      case 'infra_added':
        return `MISSING_INFRASTRUCTURE: ${e.reasonHuman}`;
      case 'compat_fix':
        return `COMPATIBILITY_FIX: ${e.reasonHuman}`;
      case 'cost_swap':
        return `COST_OPTIMIZED: ${e.reasonHuman}`;
      case 'unsupported_omitted':
        return `UNSUPPORTED_OMITTED: ${e.reasonHuman}`;
      default:
        return e.reasonHuman;
    }
  });
}
