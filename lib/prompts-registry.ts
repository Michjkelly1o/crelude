/**
 * Single import surface for every LLM prompt in the codebase.
 *
 * This file is a BARREL — it does NOT define new prompts, it only re-
 * exports the ones that live alongside their feature folders. The
 * source-of-truth for each prompt remains in its feature folder so
 * the prompt + schema + safety contract stay co-located:
 *
 *   lib/pipeline/prompts.ts            ← Step A / B / C (main pipeline)
 *   lib/n8n-scaffold/prompt.ts         ← n8n parent + sub-workflow
 *   lib/database-schema/prompt.ts      ← DB schema generation
 *   lib/architecture-decisions/prompt.ts ← Alternative-tools (ADR)
 *   lib/ai-prompt-pack/prompt.ts       ← AI Prompts pack (build plan)
 *
 * USE THIS FILE WHEN:
 *   - You want to find every prompt in the codebase from one place
 *     (e.g. `grep -nE 'export ' lib/prompts-registry.ts`).
 *   - You want a single import for tooling that touches all prompts
 *     (eval harness, prompt audit, model-comparison test harness).
 *
 * DO NOT USE THIS FILE WHEN:
 *   - You're editing a single feature's prompt. Open the feature
 *     folder directly (e.g. `lib/n8n-scaffold/prompt.ts`) so the
 *     prompt + schema + safety contract are visible together.
 *   - You're writing the prompt for a NEW feature. Make a new
 *     `lib/<feature>/prompt.ts` first, then add an export here.
 *
 * Tuning checklist (when you edit a prompt below, do these too):
 *   1. Update the feature's schema (Zod + JSON-schema) if the
 *      response shape changes — the prompt + schema are paired.
 *   2. Re-run the eval suite if one exists; otherwise smoke-test
 *      one cold-path call to verify the new prompt parses.
 *   3. Bump the relevant `*_SCHEMA_VERSION` constant if the cache
 *      shape changes so older L2 entries get cleanly invalidated.
 *   4. See `docs/Prompts-Reference.md` for the full editing recipe.
 */

// ── Main pipeline (the `/api/generate` 3-step LLM chain) ─────────────
export {
  PIPELINE_STEP_A_SYSTEM,
  PIPELINE_STEP_B_SYSTEM,
  PIPELINE_STEP_C_SYSTEM,
  buildStepARepairUserMessage,
} from '@/lib/pipeline/prompts';

// ── n8n workflow scaffold (`/api/n8n-scaffold`) ──────────────────────
export {
  N8N_SYSTEM_PROMPT,
  buildN8nUserPrompt,
  buildN8nSubWorkflowPrompt,
} from '@/lib/n8n-scaffold/prompt';

// ── Database schema generation (`/api/database-schema`) ──────────────
export {
  SCHEMA_SYSTEM_PROMPT,
  buildSchemaUserPrompt,
} from '@/lib/database-schema/prompt';

// ── Architecture Decisions / Alternative Tools (`/api/architecture-decisions`) ──
export {
  ARCHITECTURE_DECISIONS_SYSTEM_PROMPT,
  buildArchitectureDecisionsUserPrompt,
  type ToolPromptMetadata,
} from '@/lib/architecture-decisions/prompt';

// ── AI Prompts pack — the build-plan markdown (`/api/ai-prompts`) ────
export {
  AI_PROMPT_PACK_SYSTEM_PROMPT,
  buildAiPromptPackUserPrompt,
} from '@/lib/ai-prompt-pack/prompt';
