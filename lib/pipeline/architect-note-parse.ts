/**
 * Parses `architect_advisory` markdown for the Text Blueprint “Architect's note” card.
 * Supports current section headers; falls back to legacy `## What you asked for` format.
 */

export type ParsedArchitectAdjustments = {
  added: string[];
  removed: string[];
};

export type ParsedArchitectNote = {
  format: 'v2' | 'legacy';
  requestedStack: string | null;
  adjustments: ParsedArchitectAdjustments | null;
  recommendedTools: string | null;
  rationale: string | null;
  inShort: string | null;
  /** When `format === 'legacy'`, render this markdown in the detail panel. */
  legacyBody: string | null;
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sliceSectionByTitle(body: string, title: string): string | null {
  const re = new RegExp(`(^|\\n)##\\s+${escapeRegex(title)}\\b[^\\n]*(?:\\n|$)`, 'im');
  const m = body.match(re);
  if (!m || m.index === undefined) return null;
  const start = m.index + m[0].length;
  const rest = body.slice(start);
  const nextIdx = rest.search(/\n##\s+/);
  const chunk = (nextIdx < 0 ? rest : rest.slice(0, nextIdx)).trim();
  return chunk || null;
}

function parseAdjustmentLines(block: string): ParsedArchitectAdjustments {
  const added: string[] = [];
  const removed: string[] = [];
  for (const line of block.split('\n')) {
    const trimmed = line.trim();
    const addM = trimmed.match(/^[-*]\s*\*\*Added\*?\*?:\*?\*?\s*(.+)$/i);
    const remM = trimmed.match(/^[-*]\s*\*\*Removed\*?\*?:\*?\*?\s*(.+)$/i);
    if (addM) {
      for (const part of addM[1].split(',')) {
        const t = part.trim();
        if (t) added.push(t);
      }
    }
    if (remM) {
      for (const part of remM[1].split(',')) {
        const t = part.trim();
        if (t) removed.push(t);
      }
    }
  }
  return { added, removed };
}

function splitRationaleAndPolish(block: string): { rationale: string | null; inShort: string | null } {
  const parts = block.split(/\n###\s+In short\s*\n/i);
  if (parts.length >= 2) {
    return {
      rationale: parts[0].trim() || null,
      inShort: parts.slice(1).join('\n').trim() || null,
    };
  }
  return { rationale: block.trim() || null, inShort: null };
}

export function parseArchitectAdvisoryMarkdown(advisory: string): ParsedArchitectNote {
  const normalized = advisory.replace(/\r\n/g, '\n').trim();
  const empty: ParsedArchitectNote = {
    format: 'v2',
    requestedStack: null,
    adjustments: null,
    recommendedTools: null,
    rationale: null,
    inShort: null,
    legacyBody: null,
  };
  if (!normalized) return empty;

  if (
    /##\s*What you asked for\b/i.test(normalized) ||
    /##\s*What we recommend\b/i.test(normalized)
  ) {
    return {
      format: 'legacy',
      requestedStack: null,
      adjustments: null,
      recommendedTools: null,
      rationale: null,
      inShort: null,
      legacyBody: normalized,
    };
  }

  const req = sliceSectionByTitle(normalized, 'Requested stack');
  const requestedStack = req ? req.split('\n').map((l) => l.trim()).filter(Boolean)[0] ?? req.trim() : null;

  const adjBlock = sliceSectionByTitle(normalized, 'System adjustments');
  const adjustmentsRaw = adjBlock ? parseAdjustmentLines(adjBlock) : null;
  const adjustments =
    adjustmentsRaw && (adjustmentsRaw.added.length > 0 || adjustmentsRaw.removed.length > 0)
      ? adjustmentsRaw
      : null;

  const rec = sliceSectionByTitle(normalized, 'Recommended tools');
  const recommendedTools = rec
    ? rec
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .join(' ')
        .trim() || null
    : null;

  const ratBlock = sliceSectionByTitle(normalized, 'Architectural rationale');
  const { rationale, inShort } = ratBlock ? splitRationaleAndPolish(ratBlock) : { rationale: null, inShort: null };

  return {
    format: 'v2',
    requestedStack,
    adjustments,
    recommendedTools,
    rationale,
    inShort,
    legacyBody: null,
  };
}
