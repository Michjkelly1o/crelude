/**
 * Deterministic Architect's Note: compares Step A `canonical_stack` to the post-rules stack.
 * Always emits markdown for the Text Blueprint “Architect's note” card (structured sections +
 * single-sentence rationale). Optional AI polish appends `### In short` when guards pass.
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

/** Maps rule output to rationale matrix axes (deterministic copy — see docs/architect note update). */
export function inferArchitectRationaleAxes(
  ruleEvents: ArchitectRuleEvent[] | undefined,
  flags: string[]
): { redundancy: boolean; budget: boolean; missing: boolean } {
  let redundancy = false;
  let budget = false;
  let missing = false;
  if (ruleEvents && ruleEvents.length > 0) {
    for (const e of ruleEvents) {
      if (e.type === 'deduplicated' || e.type === 'unsupported_omitted') redundancy = true;
      if (e.type === 'cost_swap') budget = true;
      if (e.type === 'infra_added' || e.type === 'compat_fix') missing = true;
    }
  }
  for (const f of flags) {
    if (/^DEDUPLICATED:/i.test(f)) redundancy = true;
    if (/^COST_OPTIMIZED:/i.test(f)) budget = true;
    if (/^MISSING_INFRASTRUCTURE:/i.test(f) || /^COMPATIBILITY_FIX:/i.test(f)) missing = true;
  }
  return { redundancy, budget, missing };
}

/**
 * Single-sentence strategic rationale (no LLM). Prioritizes conflict combinations, then
 * perfect-match / blank-canvas states from the product spec.
 */
export function generateArchitectRationale(flags: {
  hasRequestedTools: boolean;
  hasChanges: boolean;
  redundancy: boolean;
  budget: boolean;
  missing: boolean;
}): string {
  const { hasRequestedTools, hasChanges, redundancy, budget, missing } = flags;

  if (hasRequestedTools && hasChanges) {
    if (redundancy && budget && missing) {
      return 'The system architecture was heavily refactored to eliminate overlapping frameworks, reduce unnecessary operating costs, and ensure native ecosystem compatibility.';
    }
    if (redundancy && budget) {
      return 'Redundant services were consolidated and high-cost layers were replaced to optimize operational budget and establish a single source of truth.';
    }
    if (redundancy && missing) {
      return 'Overlapping capabilities were standardized to a single provider, and missing core infrastructure was injected to support the full application lifecycle.';
    }
    if (redundancy) {
      return 'Redundant technical layers were consolidated to establish a single source of truth and prevent system fragmentation.';
    }
    if (budget) {
      return 'High-cost enterprise tools were replaced with unified platforms to aggressively align with budget constraints.';
    }
    if (missing) {
      return 'Foundational architecture layers were injected to support the requested integrations and ensure stable deployment.';
    }
    return 'System architecture was provisioned and optimized for deployment stability.';
  }

  if (hasRequestedTools && !hasChanges) {
    return 'The requested stack was validated for maximum compatibility, security, and deployment stability without requiring architectural modifications.';
  }

  if (!hasRequestedTools) {
    return 'A highly optimized, production-ready stack was provisioned to fulfill the core project requirements while maintaining strict ecosystem compatibility.';
  }

  return 'System architecture was provisioned and optimized for deployment stability.';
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
 * Markdown note for the Architect's note UI (always non-empty).
 * @param hasUserSpecifiedTools - from Step A `requested_tools_raw.length > 0`. When omitted,
 *   inferred as `Boolean(requestedDisplayLabels?.length)`.
 */
export function composeDeterministicArchitectNote(
  originalStack: CanonicalStackEntry[],
  finalStack: CanonicalStackEntry[],
  flags: string[],
  droppedUserTools: string[] = [],
  ruleEvents?: ArchitectRuleEvent[],
  requestedDisplayLabels?: string[],
  hasUserSpecifiedTools?: boolean
): string {
  const inferredUserTools =
    hasUserSpecifiedTools ??
    Boolean(requestedDisplayLabels && requestedDisplayLabels.length > 0);

  const multisetUnchanged =
    sortedKeySignature(originalStack) === sortedKeySignature(finalStack);
  const noSignals =
    flags.length === 0 &&
    droppedUserTools.length === 0 &&
    (ruleEvents?.length ?? 0) === 0;
  const hasChanges = !(multisetUnchanged && noSignals);

  const ledger = buildStackDeltaLedger(
    originalStack,
    finalStack,
    flags,
    droppedUserTools,
    ruleEvents,
    requestedDisplayLabels
  );

  const axes = inferArchitectRationaleAxes(ruleEvents, flags);
  const rationale = generateArchitectRationale({
    hasRequestedTools: inferredUserTools,
    hasChanges,
    redundancy: axes.redundancy,
    budget: axes.budget,
    missing: axes.missing,
  });

  const lines: string[] = [];

  if (inferredUserTools && ledger.requestedLabels.length > 0) {
    lines.push('## Requested stack');
    lines.push('');
    lines.push(ledger.requestedLabels.join(', '));
    lines.push('');
  }

  if (
    inferredUserTools &&
    hasChanges &&
    (ledger.addedLabels.length > 0 || ledger.removedLabels.length > 0)
  ) {
    lines.push('## System adjustments');
    lines.push('');
    if (ledger.addedLabels.length > 0) {
      lines.push(`- **Added:** ${ledger.addedLabels.join(', ')}`);
    }
    if (ledger.removedLabels.length > 0) {
      lines.push(`- **Removed:** ${ledger.removedLabels.join(', ')}`);
    }
    lines.push('');
  }

  if (!inferredUserTools) {
    lines.push('## Recommended tools');
    lines.push('');
    lines.push(ledger.recommendedLabels.join(', '));
    lines.push('');
  }

  lines.push('## Architectural rationale');
  lines.push('');
  lines.push(rationale);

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
