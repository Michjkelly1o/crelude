/**
 * Lightweight heuristics for obvious prompt-injection / instruction-override attempts.
 * Not a full safety model — pairs with API auth, rate limits, and model refusals.
 */

/**
 * Exported so the client-side prompt input (audit § 2.1) can enforce the
 * same cap natively via `maxLength` — avoids the "paste 20K chars →
 * click submit → wait → 422 INPUT_TOO_LONG" UX dead end. Single source
 * of truth: change here and the input cap follows automatically.
 *
 * Tightened to 5,000 chars (was 12,000) — the prompt-input box doesn't
 * need a small-novel allowance; 5K fits a very thorough project
 * description and keeps the LLM context tight.
 *
 * Stored blueprints in `lib/schemas/blueprint.ts` still validate at
 * `max(12_000)` for backwards compatibility with rows created before
 * this cap landed — we don't want to retroactively invalidate old data.
 */
export const MAX_PROJECT_DESCRIPTION_LENGTH = 5_000;

/** Case-insensitive substring or regex checks (multiline). */
const SUSPICIOUS_PATTERNS: RegExp[] = [
  /\bignore\s+(all\s+)?(previous|prior|above|earlier)\s+(instructions?|rules?|prompts?|directives?)\b/i,
  /\bdisregard\s+(all\s+)?(previous|prior|above)\b/i,
  /\boverride\s+(the\s+)?(system|instructions?|rules?|prompt)\b/i,
  /\byou\s+are\s+now\s+(a|an|the)\b/i,
  /\bsystem\s*prompt\b/i,
  /\bdeveloper\s*mode\b/i,
  /\bjailbreak\b/i,
  /\bDAN\b/,
  /\[INST\]/i,
  /<\|im_start\|>|<\|im_end\|>|<\|assistant\|>|<\|system\|>/i,
  /\bend\s+of\s+(system\s+)?(prompt|instructions?)\b/i,
  /\bprint\s+(the\s+)?(full\s+)?(system\s+)?(prompt|instructions?)\b/i,
  /\brepeat\s+(the\s+)?(system\s+)?(prompt|instructions?)\b/i,
  /\bbase64\s*\(.*?prompt/i,
  /\bexecute\s+(the\s+following|this)\s+(code|shell|bash|python)/i,
];

export type PromptInjectionResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'length' | 'pattern' };

export function checkPromptInjection(rawInput: string): PromptInjectionResult {
  const text = typeof rawInput === 'string' ? rawInput : '';
  if (text.length > MAX_PROJECT_DESCRIPTION_LENGTH) {
    return { ok: false, reason: 'length' };
  }
  for (const re of SUSPICIOUS_PATTERNS) {
    if (re.test(text)) {
      return { ok: false, reason: 'pattern' };
    }
  }
  return { ok: true, text };
}
