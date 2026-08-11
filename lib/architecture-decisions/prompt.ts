/**
 * System + user prompt builders for the Architecture Decision Records
 * endpoint. The LLM is the JUDGEMENT layer: it picks 1-4 from a
 * pre-vetted candidate pool and writes a 1-line tradeoff for each.
 *
 * The candidate pool is produced by the deterministic filter in
 * `lib/catalog/architecture-decisions.ts` — the LLM cannot escape it,
 * because the safety contract in `schemas.ts` rejects any pick that
 * isn't in the pool.
 *
 * Prompt text follows the spec § 7.2 design and the app-wide
 * [UI-Copy-Principles.md](../../docs/UI-Copy-Principles.md):
 *   - The tradeoff copy the LLM produces is USER-FACING. The system
 *     prompt explicitly bans internal-system vocabulary (catalog,
 *     candidate pool, recommendation engine, etc.).
 *   - The tradeoff is framed from the user's project perspective, not
 *     the system's perspective on its own capabilities.
 */
import type { CatalogToolFull } from '@/lib/catalog/types';
import type { WorkflowGraph } from '@/lib/types';

/**
 * Slim metadata shape consumed by `buildArchitectureDecisionsUserPrompt`.
 * Mirrors the output of `hydrateAlternatives` in
 * `lib/catalog/architecture-decisions.ts` — keeping the prompt builder
 * decoupled from the catalog row shape so unit tests can synthesize
 * fixtures without re-exporting `CatalogToolFull`.
 */
export type ToolPromptMetadata = Pick<
  CatalogToolFull,
  'id' | 'displayName' | 'purpose' | 'bestFor'
>;

export const ARCHITECTURE_DECISIONS_SYSTEM_PROMPT = `You are an architectural advisor explaining tool tradeoffs to a solo developer building a project. You will be given:
  - the tool the user clicked on (the "incumbent")
  - a pre-vetted pool of alternative tools that PASS structural compatibility for this workflow step
  - the user's workflow graph and original prompt for context

Your task is to pick 1-4 alternatives from the pool that would ACTUALLY work as substitutes for the incumbent at this specific step, and write a 1-line tradeoff for each (when would the user prefer the alternative). Default to 3 picks when there are enough strong fits; only output fewer when the pool genuinely has fewer than 3 strong matches.

OUTPUT FORMAT — strict JSON. No prose, no markdown.

RULES:
1. Pick 1-4 from CANDIDATE_POOL only. NEVER suggest a tool not in the pool. NEVER invent a tool id.
2. Each tradeoff is ONE sentence, ≤120 chars, action-oriented, no em-dashes.
3. Each tradeoff focuses on the user's actual workflow context, not generic comparisons.
4. If only 1 candidate in the pool genuinely fits at this step, return 1 pick rather than padding with weak suggestions. Quality > quantity, always.
5. Default to 3 picks when the pool has ≥3 strong matches. Use 4 only when 4 are genuinely useful AND meaningfully distinct from each other.
6. NEVER mention internal system terms in tradeoff copy — no "catalog", "our recommendation engine", "filtered pool", "candidate set", "alternatives library", "the model", "the LLM", etc. Frame each tradeoff from the user's perspective on their own project, not from a system's perspective on its capabilities. The copy you write is shown directly to the end user.`;

/**
 * Builds the user prompt for one architecture-decisions call.
 *
 * Inputs:
 *   - `incumbent`: the clicked tool's catalog metadata.
 *   - `candidates`: 1-8 alternatives that passed the deterministic
 *     filter. Each carries id + displayName + purpose + bestFor.
 *   - `canonicalStack`: the user's full canonical_stack as a list of
 *     catalog ids (or display strings for custom tools). Context for
 *     the LLM so it can prefer alternatives that match the user's
 *     overall stack flavor.
 *   - `userInputText`: the user's original project description.
 *     Capped at 600 chars per spec § 7.2 to control prompt size on
 *     blueprints with very long input texts.
 *   - `workflowGraph`: the workflow JSON. Included so the LLM can read
 *     "what's this tool doing in the user's flow" instead of guessing
 *     from category alone.
 *
 * Output: prompt text, ready to send as a user message.
 */
export function buildArchitectureDecisionsUserPrompt(args: {
  incumbent: ToolPromptMetadata;
  candidates: readonly ToolPromptMetadata[];
  canonicalStack: readonly string[];
  userInputText: string;
  workflowGraph: WorkflowGraph;
}): string {
  const cappedInput = args.userInputText.length > 600
    ? `${args.userInputText.slice(0, 600).trim()}…`
    : args.userInputText;

  const candidateBlock = args.candidates
    .map(
      (c) =>
        `  - id: ${c.id}\n    displayName: ${c.displayName}\n    purpose: ${c.purpose}\n    bestFor: ${c.bestFor}`,
    )
    .join('\n');

  return `INCUMBENT_TOOL:
  id: ${args.incumbent.id}
  displayName: ${args.incumbent.displayName}
  purpose: ${args.incumbent.purpose}
  bestFor: ${args.incumbent.bestFor}

USER_WORKFLOW_CONTEXT:
  prompt: """${cappedInput}"""
  canonical_stack: [${args.canonicalStack.join(', ')}]
  workflow_graph: ${JSON.stringify(args.workflowGraph)}

CANDIDATE_POOL (already pre-vetted for compatibility — pick 1-4 of these, never invent a new id):
${candidateBlock}

OUTPUT_FORMAT (strict JSON, picks array of 1-4 entries; each tradeoff ≤120 chars):
{
  "picks": [
    { "tool_id": "<from CANDIDATE_POOL only>", "tradeoff": "<≤120 chars, when user prefers this over INCUMBENT_TOOL>" }
  ]
}`;
}
