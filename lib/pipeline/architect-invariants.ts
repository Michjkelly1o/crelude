/**
 * Hard contract checks: final stack must be explainable from explicit user tools + rule events.
 */
import { getToolById } from '@/lib/catalog/lookup';
import type { ArchitectRuleEvent } from '@/lib/pipeline/rule-events';
import { type CanonicalStackEntry, isCatalogStackIdEntry } from '@/lib/schemas/project-plan';

function catalogIds(stack: CanonicalStackEntry[]): string[] {
  return stack.filter(isCatalogStackIdEntry);
}

function displayLabels(stack: CanonicalStackEntry[]): string[] {
  return stack.map((e) => (isCatalogStackIdEntry(e) ? getToolById(e)?.displayName ?? e : e.name.trim()));
}

/** All catalog ids introduced by rule engine (additions; cost swap adds replacement). */
export function collectRuleAddedIds(events: ArchitectRuleEvent[]): Set<string> {
  const s = new Set<string>();
  for (const ev of events) {
    for (const id of ev.addedTools) s.add(id);
  }
  return s;
}

export type InvariantResult = { ok: true } | { ok: false; reason: string };

export function assertStackExplainable(
  explicitStack: CanonicalStackEntry[],
  finalStack: CanonicalStackEntry[],
  events: ArchitectRuleEvent[]
): InvariantResult {
  const explicitIds = new Set(catalogIds(explicitStack));
  const ruleAdded = collectRuleAddedIds(events);
  const finalIds = catalogIds(finalStack);

  for (const id of finalIds) {
    if (!explicitIds.has(id) && !ruleAdded.has(id)) {
      return {
        ok: false,
        reason: `final stack contains ${id} not in explicit user tools and not added by any rule event`,
      };
    }
  }

  const multisetBefore = [...explicitIds].sort().join('|');
  const multisetAfter = [...new Set(finalIds)].sort().join('|');
  if (multisetBefore !== multisetAfter && events.length === 0) {
    return { ok: false, reason: 'stack changed but no rule events recorded' };
  }

  return { ok: true };
}

/** Optional: disallow polish mentioning unknown tool tokens (display names / ids). */
export function allowedMentionTokens(
  finalStack: CanonicalStackEntry[],
  events: ArchitectRuleEvent[]
): Set<string> {
  const s = new Set<string>();
  for (const label of displayLabels(finalStack)) {
    s.add(label.toLowerCase());
  }
  for (const id of catalogIds(finalStack)) {
    s.add(id.toLowerCase());
    const dn = getToolById(id)?.displayName;
    if (dn) s.add(dn.toLowerCase());
  }
  for (const ev of events) {
    for (const id of [...ev.addedTools, ...ev.removedTools, ...ev.beforeTools, ...ev.afterTools]) {
      s.add(id.toLowerCase());
      const d = getToolById(id)?.displayName;
      if (d) s.add(d.toLowerCase());
    }
    if (ev.alternativesConsidered) {
      for (const id of ev.alternativesConsidered) {
        s.add(id.toLowerCase());
        const d = getToolById(id)?.displayName;
        if (d) s.add(d.toLowerCase());
      }
    }
  }
  return s;
}
