/**
 * Post-Step-B narrative linter.
 *
 * Why this exists: gpt-4o-mini frequently echoes a user-typed product name
 * (e.g. "WhatsApp") inside breakdown_markdown even when the server has dropped
 * that tool from the canonical stack. The resulting blueprint reads like:
 *
 *   "Automated WhatsApp reminders dispatched via Resend."
 *
 * which is internally inconsistent — the workflow diagram + recommended stack
 * (built deterministically from CANONICAL_STACK) show Resend only. This module
 * scans the narrative and surgically removes the dropped-brand phrasing so the
 * narrative matches what we actually ship.
 *
 * Aggressive rewrite is intentionally bounded — we don't try to paraphrase, we
 * just delete the dropped-brand mention and let the surrounding sentence carry
 * the capability. Anything we can't safely rewrite is logged for visibility.
 */

export type NarrativeLintIssue = {
  tool: string;
  matchCount: number;
  /** First ~80 chars around the first match — for log readability. */
  sample: string;
};

export type NarrativeLintResult = {
  cleaned: string;
  issues: NarrativeLintIssue[];
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sampleAround(text: string, idx: number, len: number): string {
  const start = Math.max(0, idx - 24);
  const end = Math.min(text.length, idx + len + 32);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

/**
 * Removes mentions of any dropped tool name inside breakdown_markdown.
 *
 * Strategy per match:
 *  - Strip phrasings like "WhatsApp reminders", "WhatsApp messages", "via WhatsApp",
 *    "WhatsApp-based ...", "automated WhatsApp ...".
 *  - When in doubt, replace the bare brand token with an empty string and let the
 *    surrounding capability noun stand alone.
 *  - Collapse whitespace and double spaces created by the deletions.
 *
 * The function NEVER touches the architect's note (which is handled separately
 * by composeDeterministicArchitectNote — that's where omission acknowledgements
 * belong).
 */
export function lintBreakdownNarrative(
  markdown: string,
  droppedTools: string[]
): NarrativeLintResult {
  if (!droppedTools.length) {
    return { cleaned: markdown, issues: [] };
  }

  // Trim and dedupe
  const tools = [...new Set(droppedTools.map((t) => t.trim()).filter(Boolean))];
  if (!tools.length) return { cleaned: markdown, issues: [] };

  let cleaned = markdown;
  const issues: NarrativeLintIssue[] = [];

  for (const tool of tools) {
    const safe = escapeRegex(tool);

    // 1. Phrases like "via WhatsApp", "through WhatsApp", "using WhatsApp",
    //    "with WhatsApp", "on WhatsApp" — strip the whole prepositional phrase.
    const prepRe = new RegExp(
      `\\s*\\b(?:via|through|using|with|on|by)\\s+${safe}\\b`,
      'gi'
    );

    // 2. Phrases like "WhatsApp reminders", "WhatsApp messages", "WhatsApp notifications",
    //    "WhatsApp-based reminders" — keep the trailing capability noun, drop the brand.
    const adjRe = new RegExp(
      `\\b${safe}[-\\s]+((?:reminder|message|notification|alert|email|sms|update|delivery|integration|workflow|sync|automation|webhook|sheet)s?)\\b`,
      'gi'
    );

    // 3. Bare brand token — last resort, just delete it.
    const bareRe = new RegExp(`\\b${safe}\\b`, 'gi');

    let count = 0;
    let firstIdx = -1;

    cleaned = cleaned.replace(prepRe, (m, _g, offset: number) => {
      if (firstIdx < 0) firstIdx = offset;
      count += 1;
      return '';
    });
    cleaned = cleaned.replace(adjRe, (m, capability: string, offset: number) => {
      if (firstIdx < 0) firstIdx = offset;
      count += 1;
      return capability;
    });
    cleaned = cleaned.replace(bareRe, (m, offset: number) => {
      if (firstIdx < 0) firstIdx = offset;
      count += 1;
      return '';
    });

    if (count > 0) {
      issues.push({
        tool,
        matchCount: count,
        sample:
          firstIdx >= 0
            ? sampleAround(markdown, firstIdx, tool.length)
            : '',
      });
    }
  }

  // Tidy up the collateral damage from deletions:
  //  - double spaces            "send  reminders"     → "send reminders"
  //  - space before punctuation "deliver , then save" → "deliver, then save"
  //  - empty parentheses        "send reminders ()"   → "send reminders"
  //  - double bullets / orphan punctuation
  cleaned = cleaned
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .replace(/\n[ \t]+\n/g, '\n\n');

  // Audit § 2.5 — additional post-strip passes for the grammar-break
  // residue the bare-token deletion can leave:
  //
  //  1. Orphan duplicates. "send reminders reminders" (collapsed across
  //     paragraph boundaries by an earlier scrub) is not grammatical.
  //     Collapse adjacent-word duplicates that are same-line and case-
  //     insensitively identical. Threshold = **≥5 chars** so common
  //     short function-word doubles ("had had", "that that", "in in",
  //     "and and") that are legitimate or intentional don't get
  //     incorrectly merged.
  //
  //  2. Leading whitespace on lines (deletion residue at the very start).
  //
  //  3. Sentence-start lowercase. Two paths trigger this:
  //       (a) Deleting a bare brand token at the START of a sentence
  //           ("WhatsApp is fast." → "is fast.") leaves the line opener
  //           lowercase after step (2) strips the leading space.
  //       (b) An interior period+lowercase ("Done. resend the email.")
  //           that pre-existed or that an adjacent strip exposed.
  //     Re-capitalize both: line openers AND post-`.`/`?`/`!` openers.
  cleaned = cleaned
    // (1) orphan duplicates — ≥5 chars exempts short legit doubles
    .replace(/\b(\w{5,})\s+\1\b/gi, '$1')
    // (2) leading whitespace on lines (only when followed by non-space)
    .replace(/^[ \t]+(?=\S)/gm, '')
    // (3a) re-capitalize line openers
    .replace(/^([a-z])/gm, (_m, c: string) => c.toUpperCase())
    // (3b) re-capitalize after `.`/`?`/`!` + space(s)
    .replace(/([.!?])\s+([a-z])/g, (_m, p, c: string) => `${p} ${c.toUpperCase()}`);

  return { cleaned, issues };
}
