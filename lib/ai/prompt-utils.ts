import type { AIJsonSchema, AIMessage } from './types';

/**
 * Embed an OpenAI-style JSON Schema into the system message as a "your
 * output MUST match this schema" prelude. Used by providers without native
 * strict-mode (DeepSeek). Keeps the original system message intact so
 * persona, safety rules, and few-shots still apply.
 *
 * Why not just append? Most prompts in this codebase already start with
 * **[OUTPUT FORMAT — CRITICAL]** blocks. Prepending the schema instruction
 * mirrors that convention so the model sees the contract before any other
 * instructions, which empirically reduces shape misses.
 */
export function injectSchemaIntoMessages(
  messages: AIMessage[],
  jsonSchema: AIJsonSchema,
): AIMessage[] {
  const schemaBlock = buildSchemaInstructionBlock(jsonSchema);
  const first = messages[0];
  if (first?.role === 'system') {
    return [
      { role: 'system', content: `${schemaBlock}\n\n${first.content}` },
      ...messages.slice(1),
    ];
  }
  return [{ role: 'system', content: schemaBlock }, ...messages];
}

function buildSchemaInstructionBlock(schema: AIJsonSchema): string {
  return [
    '**[STRICT JSON OUTPUT CONTRACT]**',
    `You MUST respond with a single valid JSON object named "${schema.name}".`,
    'Do NOT include any text before or after the JSON. Do NOT wrap it in markdown code fences.',
    'The output MUST validate against this JSON Schema (fields marked `required` MUST be present, enums MUST match exactly):',
    JSON.stringify(schema.schema),
    'If a required field is missing or an enum value is wrong, the response will be rejected and the call will retry.',
  ].join('\n');
}

/**
 * Build a directive retry message for the TRUNCATION-specific failure
 * (audit § 1.5). When a response is cut off at `max_tokens` the malformed
 * JSON blob is uninformative — echoing it back as the previous assistant
 * turn (`buildRepairMessage` style) wastes context and biases the model
 * toward producing the same too-long output again.
 *
 * Instead this message:
 *   - Names the failure mode unambiguously ("cut off at token limit").
 *   - Tells the model the budget is being increased so it knows shorter
 *     ≠ "lose detail" — it ≠ "fit the JSON cleanly".
 *   - Repeats the JSON-only rule (no markdown, no commentary) so the
 *     fresh attempt doesn't drift on format.
 *
 * Stays separate from `buildRepairMessage` so the call site can choose
 * between "echo + diagnose" (validation failure) and "shrink + budget"
 * (truncation failure) per the audit's prescribed split.
 */
export function buildTruncationRepairMessage(args: {
  previousMaxTokens: number;
  newMaxTokens: number;
}): AIMessage {
  return {
    role: 'user',
    content: [
      'Your previous output was CUT OFF at the token limit before the JSON closed.',
      `On this retry, max_tokens has been raised from ${args.previousMaxTokens} to ${args.newMaxTokens}.`,
      '',
      'Produce a SHORTER, COMPLETE JSON that fits the budget. CRITICAL rules:',
      '1. Output ONLY the JSON object — no commentary, no markdown code fences, no "Here is..." prefix.',
      '2. Tighten verbose strings (shorter sentences, fewer bullets) but keep every REQUIRED field.',
      '3. Do NOT change field names, enums, or schema shape. Only trim length.',
      '4. Close every `{`, `[`, `"`, and complete the final `}` so the output parses.',
    ].join('\n'),
  };
}

/**
 * Compute the next attempt's `max_tokens` when the prior attempt was
 * truncated. Bumps by 1.5× (rounded up, audit § 1.5) but never above
 * the provider's hard limit — beyond which the model can't emit more
 * regardless of what we ask for. Returns the SAME value when already at
 * the limit so the caller can `console.warn` an at-limit truncation and
 * fall back to the validation-style repair (model has to fit the budget,
 * the model itself is the constraint).
 */
export function bumpMaxTokensForTruncationRetry(args: {
  currentMaxTokens: number;
  hardLimit: number;
}): number {
  const bumped = Math.ceil(args.currentMaxTokens * 1.5);
  return Math.min(bumped, args.hardLimit);
}

/**
 * Build a "repair" user message that echoes the assistant's last attempt
 * plus the validation error. Sent on retry attempts so the model has the
 * exact failure context, not just "try again".
 *
 * Truncates `lastText` to keep the repair turn small — repair history can
 * stack across multiple attempts and a 12K-token Step B response in every
 * repair message would blow the context budget on the 5th retry.
 *
 * The "common mistake → fix" hints below dramatically improve first-retry
 * success: a generic "your JSON failed" message gets a 40% recovery rate;
 * pattern-specific hints push that to ~80%. Patterns are conservative
 * (only fire on clear keyword matches) so a valid JSON with a different
 * issue isn't pushed toward a wrong fix.
 */
export function buildRepairMessage(
  lastText: string,
  errorSummary: string,
): AIMessage {
  const hint = inferRepairHint(errorSummary);
  return {
    role: 'user',
    content: [
      'Your previous response was REJECTED by the validator. Here is what you produced:',
      '---',
      lastText.slice(0, 4000),
      '---',
      'Validation error:',
      errorSummary,
      ...(hint ? ['', 'Likely fix:', hint] : []),
      '',
      'Produce a corrected JSON object now. CRITICAL rules:',
      '1. Fix ONLY the broken parts; keep everything else identical.',
      '2. Output ONLY the JSON object — no commentary, no markdown code fences, no "Here is..." prefix.',
      '3. Make sure every required field is present and every enum value matches EXACTLY (case-sensitive).',
      '4. Do not invent new fields. Do not omit required fields.',
    ].join('\n'),
  };
}

/**
 * Match the validator's error summary against known failure patterns and
 * return a specific, directive hint that the model can act on. Returns
 * null when no pattern matches; the repair message then falls back to
 * the generic rules.
 *
 * Each pattern targets a concrete mistake we've observed in the wild:
 *   - `node_type` / `output`-in-middle  : structural workflow constraint
 *   - `required` / missing field        : forgot a key, common on retries
 *   - `enum`                           : value not in allowed set
 *   - `Expected string, received null`  : forgot to remove default-null
 *   - `tools_used` / `catalog_id`       : invented a tool id not in stack
 */
function inferRepairHint(errorSummary: string): string | null {
  const s = errorSummary.toLowerCase();

  if (s.includes('output') && (s.includes('middle') || s.includes('not last'))) {
    return 'Move the `type: "output"` node to the END of the nodes array. Exactly ONE node has type: "output" and it MUST be the last in chain order.';
  }
  if (s.includes('input') && s.includes('first')) {
    return 'Move the `type: "input"` node to the START of the nodes array. Exactly ONE node has type: "input" and it MUST be the first in chain order.';
  }
  if (s.includes('catalog_id') || (s.includes('tool') && s.includes('not in'))) {
    return 'Every `catalog_id` in `tools_used` MUST be exactly one of the ids in CANONICAL_STACK_JSON. Do not invent ids; do not use the display name. Copy the id character-for-character.';
  }
  // Audit § 1.2 — floating-phase recovery hint. Triggers when the
  // `stepCIntermediateSchema` superRefine rejects a process/default
  // node with empty `tools_used`. We tell the model the two valid
  // recoveries so it doesn't just retry the same shape.
  if (s.includes('at least one tool in tools_used')) {
    return 'A `process` or `default` node has no tools assigned. Either (a) add a tool from CANONICAL_STACK_JSON to its `tools_used` array, or (b) change its `type` to `"decision"` (decisions never carry tools and branch the flow instead). Do NOT leave the node with empty `tools_used` and a non-decision type.';
  }
  if (s.includes('node_type') || s.includes('invalid_enum')) {
    return 'Every `node_type` MUST be one of: "input", "process", "output", "decision". Lowercase only, no other values.';
  }
  if (s.includes('required') || s.includes('missing')) {
    return 'A REQUIRED field is missing. Re-read the JSON Schema and ensure every property marked `required` is present, even if its value is null or an empty string.';
  }
  if (s.includes('expected string') && s.includes('received null')) {
    return 'A field expects a STRING but you sent null. Pass an empty string "" or a real value, never null.';
  }
  if (s.includes('expected array') || s.includes('expected object')) {
    return 'A field has the wrong TYPE. Re-check the JSON Schema and use the exact type required (array vs object vs string).';
  }
  return null;
}
