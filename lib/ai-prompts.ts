/**
 * Provider-agnostic user-message builder for the generation pipeline.
 *
 * History: this file (formerly `lib/openai.ts`) used to hold a legacy
 * single-shot `SYSTEM_PROMPT` + `BLUEPRINT_JSON_SCHEMA` that read
 * `docs/core_tools.md` and `docs/few_shot_examples.md` at runtime. All of that
 * was removed 2026-08 — the app generates via the split Step A/B/C pipeline in
 * `lib/pipeline/`, which sources tools from the Supabase-derived catalog
 * (`lib/catalog/`), not from those docs. Only `buildUserMessage` survives; it's
 * consumed by `lib/pipeline/prompts.ts` and `lib/pipeline/generate-blueprint.ts`.
 */

// ── Helper: Build user message ────────────────────────────────────────────────

export function buildUserMessage(
  inputText: string,
  comfortLevel: string,
  primaryGoal: string
): string {
  const comfortLabel =
    comfortLevel === 'visual'
      ? 'Visual/No-Code Focused (prefers drag-and-drop tools)'
      : 'Scripter/Low-Code Comfortable (comfortable with code snippets)';

  const goalLabel =
    primaryGoal === 'personal'
      ? 'Personal Workflow/Tool (building for own use)'
      : 'Scalable SaaS/Product (building for users/customers)';

  return `PROJECT DESCRIPTION:
${inputText}

TECHNICAL COMFORT LEVEL: ${comfortLabel}
PRIMARY GOAL: ${goalLabel}

Please generate a complete technical blueprint for this project following all formatting and schema rules exactly.

CONSISTENCY (non-negotiable): The **same** vendor names must appear in Financial Forecast (Development line items), The Recommended Stack, and workflow tool nodes—no extras in one section that are missing from another. Wire every stack vendor in the diagram with a dependency edge to a primary step.`;
}
