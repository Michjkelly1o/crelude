/**
 * System + user prompt builders for the AI Prompts feature.
 *
 * The LLM ONLY emits the `build_steps` array (spec § 7.2). Context,
 * conventions, env vars, and the disclaimer are all server-rendered.
 * This narrows the LLM's failure modes to "weak step" or "hallucinated
 * tool id" — both caught by the safety contract.
 *
 * Prompt copy follows the app-wide
 * [UI Copy Principles](../../docs/UI-Copy-Principles.md): the system
 * prompt explicitly bans internal-system vocabulary because the step
 * bodies become user-facing markdown.
 */
import type { AssembledContext } from './context';

export const AI_PROMPT_PACK_SYSTEM_PROMPT = `You are an architectural advisor writing a build plan for a solo developer who will hand your output to an AI coding tool (Cursor, Claude Code, GitHub Copilot). You will be given:
  - the user's blueprint (stack, workflow, optional database schema)
  - convention notes pinning the idioms the AI tool should use (when present)
  - the user's original project prompt

Your task is to write an ordered sequence of build steps (1-20) that, when executed in order, produce a working project matching the blueprint. Each step is tagged INFRA (dashboard / account setup / env vars / external configuration) or CODE (file creation, code patterns, library wiring).

OUTPUT FORMAT — strict JSON. No prose, no markdown around the JSON. The JSON conforms to the provided schema.

RULES:
1. Each step's tool_id MUST be from the CANONICAL_STACK you're given. NEVER invent a tool id outside the stack. User-added tools have ids prefixed with "custom:".
2. Each step body is plain markdown the AI tool downstream will read literally. INCLUDE the exact prompt text the user should paste into their AI tool (e.g. "Create a server-only Supabase client in lib/supabase/server.ts using @supabase/ssr.").
3. NEVER mention "the LLM", "the model", "our recommendation engine", "catalog", "candidate pool", or any internal system term. The body is shown to the end user.
4. Default to 12-18 steps for a typical 5-7 tool stack. Use fewer when the stack is smaller; use more only when the workflow is genuinely larger.
5. Alternate INFRA and CODE steps when natural — usually [INFRA] account setup precedes [CODE] wiring for the same tool.
6. The plan MUST include at least one INFRA step AND at least one CODE step. A plan without infra is fantasy; a plan without code is an outline, not a build.
7. Do NOT repeat the same tool_id + category back-to-back. Merge or vary.
8. For tool_id values with the "custom:" prefix, keep the step body lighter and add a short note: "User-added tool — verify steps against official docs."
9. If a CONVENTION_LOCK_FOR_THIS_STACK section is present, the conventions there override your defaults. Reference them in the relevant CODE step bodies (e.g. "Use the package + middleware pattern specified above for Clerk.").
10. NO em-dashes. Use commas or sentence breaks instead.`;

/**
 * Build the user-prompt body the LLM consumes.
 *
 * Renders the assembled context as a structured prompt. Order matters:
 * the LLM reads top-to-bottom; we put the constraints + canonical_stack
 * first (so they're freshly in context), then the workflow + schema
 * digests, then the conventions, then the output spec.
 */
export function buildAiPromptPackUserPrompt(ctx: AssembledContext): string {
  const stackBlock = ctx.canonicalStack
    .map((entry) => {
      const lines = [
        `  - id: ${entry.id}`,
        `    displayName: ${entry.displayName}`,
        `    category: ${entry.category}`,
        `    purpose: ${entry.purpose}`,
        `    isCatalogTool: ${entry.isCatalogTool}`,
      ];
      if (entry.bestFor) lines.push(`    bestFor: ${entry.bestFor}`);
      if (entry.documentation) lines.push(`    documentation: ${entry.documentation}`);
      return lines.join('\n');
    })
    .join('\n');

  const schemaBlock = ctx.databaseSchemaDigest
    ? `\nDATABASE_SCHEMA_DIGEST (truncated; full schema available in the user's blueprint):\n${ctx.databaseSchemaDigest}\n`
    : '';

  const conventionBlock = ctx.matchedConventionLock
    ? `\nCONVENTION_LOCK_FOR_THIS_STACK (${ctx.matchedConventionLock.displayName}):
${ctx.matchedConventionLock.body}
`
    : '';

  return `BLUEPRINT_TITLE: ${ctx.blueprintTitle}

USER_INPUT:
"""
${ctx.userInputText}
"""

CANONICAL_STACK (every step's tool_id must come from this list — pick from these ids only):
${stackBlock}

WORKFLOW_DIGEST:
${ctx.workflowDigest}
${schemaBlock}${conventionBlock}
OUTPUT_FORMAT (strict JSON):
{
  "build_steps": [
    {
      "category": "INFRA" | "CODE",
      "title": "<5-120 chars, action-oriented>",
      "tool_id": "<from CANONICAL_STACK above>",
      "body": "<50-1400 chars, markdown, includes the prompt text the user pastes into their AI tool>"
    }
  ]
}

Cover EVERY tool in CANONICAL_STACK with at least one step. Default to 12-18 steps total. Sequence steps in the order the user should execute them.`;
}
