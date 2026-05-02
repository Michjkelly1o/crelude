/**
 * Deterministic Architect's Note: compares Step A `canonical_stack` to the post-rules stack.
 * Returns null when multiset of tools is unchanged and no rule flags fired (100% match).
 * When `ruleEvents` are passed, "why" bullets use typed events (incl. alternatives), not string flags.
 * Optional one-paragraph AI polish is appended only when it passes lightweight guards.
 */
import { getToolById } from '@/lib/catalog/lookup';
import type { ArchitectRuleEvent, ArchitectRuleEventType } from '@/lib/pipeline/rule-events';
import { type CanonicalStackEntry, isCatalogStackIdEntry } from '@/lib/schemas/project-plan';

export type StackDeltaReason = { rule: string; detail: string };

function eventTypeToRuleLabel(type: ArchitectRuleEventType): string {
  switch (type) {
    case 'deduplicated':
      return 'Category deduplication';
    case 'infra_added':
      return 'Filled infrastructure gaps';
    case 'compat_fix':
      return 'Prevented conflicts';
    case 'cost_swap':
      return 'Optimized for budget';
    case 'unsupported_omitted':
      return 'Unsupported or overlapping tools';
    default:
      return 'Architect adjustment';
  }
}

export function eventToReason(e: ArchitectRuleEvent): StackDeltaReason {
  let detail = e.reasonHuman.trim();
  const alt = e.alternativesConsidered?.filter(Boolean) ?? [];
  if (alt.length > 0) {
    const labels = alt.map((id) => getToolById(id)?.displayName ?? id);
    detail = `${detail} Alternatives considered: ${labels.join(', ')}.`;
  }
  return { rule: eventTypeToRuleLabel(e.type), detail };
}

function entryLabel(e: CanonicalStackEntry): string {
  if (isCatalogStackIdEntry(e)) return getToolById(e)?.displayName ?? e;
  return e.name.trim();
}

function entryKey(e: CanonicalStackEntry): string {
  if (isCatalogStackIdEntry(e)) return `id:${e}`;
  return `c:${e.name.trim().toLowerCase()}`;
}

function sortedKeySignature(stack: CanonicalStackEntry[]): string {
  return [...stack.map(entryKey)].sort().join('\0');
}

function flagToReason(flag: string): StackDeltaReason {
  const t = flag.trim();
  if (t.startsWith('DEDUPLICATED:')) {
    const omittedMatch = t.match(/Omitted:\s*(.+?)\.?$/i);
    const omitted = omittedMatch ? omittedMatch[1].trim() : 'redundant tools';
    return {
      rule: 'Category deduplication',
      detail: `Removed ${omitted} to keep one best-fit tool per category.`,
    };
  }
  if (t.startsWith('MISSING_INFRASTRUCTURE:')) {
    return {
      rule: 'Filled infrastructure gaps',
      detail: t.replace(/^MISSING_INFRASTRUCTURE:\s*/i, '').trim(),
    };
  }
  if (t.startsWith('COMPATIBILITY_FIX:')) {
    return {
      rule: 'Prevented conflicts',
      detail: t.replace(/^COMPATIBILITY_FIX:\s*/i, '').trim(),
    };
  }
  if (t.startsWith('COST_OPTIMIZED:')) {
    return { 
      rule: 'Optimized for budget', 
      detail: t.replace(/^COST_OPTIMIZED:\s*/i, '').trim() 
    };
  }
  return { rule: 'Architect adjustment', detail: t };
}

export function buildStackDeltaLedger(
  originalStack: CanonicalStackEntry[],
  finalStack: CanonicalStackEntry[],
  flags: string[],
  droppedUserTools: string[] = [],
  ruleEvents?: ArchitectRuleEvent[],
  /** When set, "What you asked for" uses these labels only (from `requested_tools_raw`), not resolved stack + dropped. */
  requestedDisplayLabels?: string[]
) {
  const origKeys = new Set(originalStack.map(entryKey));
  const finalKeys = new Set(finalStack.map(entryKey));
  const keptLabels: string[] = [];
  const addedLabels: string[] = [];
  const removedLabels: string[] = [];
  
  for (const e of finalStack) {
    if (origKeys.has(entryKey(e))) keptLabels.push(entryLabel(e));
  }
  for (const e of finalStack) {
    if (!origKeys.has(entryKey(e))) addedLabels.push(entryLabel(e));
  }
  for (const e of originalStack) {
    if (!finalKeys.has(entryKey(e))) removedLabels.push(entryLabel(e));
  }

  const requestedLabels =
    requestedDisplayLabels !== undefined && requestedDisplayLabels.length > 0
      ? [...requestedDisplayLabels]
      : [...originalStack.map(entryLabel), ...droppedUserTools];
  
  // Unmapped names the user asked for (dropped) — show as removed from plan when not only using explicit requested labels
  const finalRemovedLabels = [...removedLabels, ...droppedUserTools];
  
  const fromEvents =
    ruleEvents && ruleEvents.length > 0 ? ruleEvents.map(eventToReason) : null;
  const finalReasons: StackDeltaReason[] = fromEvents ?? flags.map(flagToReason);

  const hasUnsupportedEvent = ruleEvents?.some((e) => e.type === 'unsupported_omitted');
  if (droppedUserTools.length > 0 && !hasUnsupportedEvent) {
    finalReasons.push({
      rule: 'Unsupported or overlapping tools',
      detail: `We omitted ${droppedUserTools.join(', ')} because they fall outside our verified catalog or overlap heavily with standard selections.`,
    });
  }

  return {
    requestedLabels,
    recommendedLabels: finalStack.map(entryLabel),
    keptLabels,
    addedLabels,
    removedLabels: finalRemovedLabels, // Use the new combined list
    reasons: finalReasons,             // Use the new combined reasons
  };
}

/**
 * Markdown note for UI. Null when stack multiset unchanged and nothing to explain
 * (no flags, events, or dropped tools).
 * Sections are omitted when empty so the note only surfaces relevant deltas.
 */
export function composeDeterministicArchitectNote(
  originalStack: CanonicalStackEntry[],
  finalStack: CanonicalStackEntry[],
  flags: string[],
  droppedUserTools: string[] = [],
  ruleEvents?: ArchitectRuleEvent[],
  requestedDisplayLabels?: string[]
): string | null {
  if (
    sortedKeySignature(originalStack) === sortedKeySignature(finalStack) &&
    flags.length === 0 &&
    droppedUserTools.length === 0 &&
    (ruleEvents?.length ?? 0) === 0
  ) {
    return null;
  }
  const ledger = buildStackDeltaLedger(
    originalStack,
    finalStack,
    flags,
    droppedUserTools,
    ruleEvents,
    requestedDisplayLabels
  );
  const lines: string[] = [];

  if (ledger.requestedLabels.length > 0) {
    lines.push('## What you asked for');
    lines.push('');
    lines.push(`- **Requested:** ${ledger.requestedLabels.join(', ')}`);
    lines.push('');
  }

  lines.push('## What we recommend');
  lines.push('');
  const recLines: string[] = [];
  if (ledger.keptLabels.length > 0) {
    recLines.push(`**Unchanged:** ${ledger.keptLabels.join(', ')}`);
  }
  if (ledger.addedLabels.length > 0) {
    recLines.push(`**Added:** ${ledger.addedLabels.join(', ')}`);
  }
  if (ledger.removedLabels.length > 0) {
    recLines.push(`**Removed:** ${ledger.removedLabels.join(', ')}`);
  }
  if (recLines.length > 0) {
    for (const rl of recLines) lines.push(`- ${rl}`);
  } else {
    lines.push(`- **Recommended stack:** ${ledger.recommendedLabels.join(', ')}`);
  }
  lines.push('');

  if (ledger.reasons.length > 0) {
    lines.push('## Why we made these changes');
    lines.push('');
    for (const r of ledger.reasons) {
      lines.push(`- **${r.rule}:** ${r.detail}`);
    }
  }

  return lines.join('\n').trim();
}

/**
 * Append a short AI paragraph only when it looks like tone polish, not a second full advisory.
 */
export function appendOptionalArchitectPolish(
  deterministicNote: string,
  polish: string | null | undefined
): string {
  const p = polish?.trim();
  if (!p || p.length < 20) return deterministicNote;
  if (p.length > 800) return deterministicNote;
  if (/^We refined your requested stack/i.test(p)) return deterministicNote;
  if (/\*\*Kept:\*\*|\*\*Omitted:\*\*/i.test(p)) return deterministicNote;
  if (/^##\s/m.test(p)) return deterministicNote;
  return `${deterministicNote}\n\n### In short\n\n${p}`;
}
