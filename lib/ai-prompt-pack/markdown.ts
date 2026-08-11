/**
 * Deterministic server-side markdown renderer for the AI Prompts feature.
 *
 * Pure function. Takes the validated LLM output + the assembled context
 * and produces the final `.md` payload the user sees in the modal /
 * downloads to disk.
 *
 * Why server-render (not have the LLM emit markdown directly):
 *   - The LLM ONLY writes the build_steps array (spec § 7.2). Everything
 *     else (disclaimer, context, conventions, env vars, intro) is server-
 *     side deterministic. The LLM cannot break the format, omit the
 *     disclaimer, or reorder sections.
 *   - Same input → same output. This is critical for the spec § 14
 *     acceptance criterion "deterministic markdown".
 *
 * See [docs/Feature-Specification-AI-Prompts.md](../../docs/Feature-Specification-AI-Prompts.md)
 * § 9 + § 10.4.
 */
import { AI_PROMPTS_DISCLAIMER, NO_CONVENTION_LOCK_NOTE } from './copy';
import type { AssembledContext } from './context';
import type { AiPromptPackResponse, BuildStep } from './schemas';

export type RenderArgs = {
  context: AssembledContext;
  llmOutput: AiPromptPackResponse;
  generatedAt: string;
};

/**
 * Compose the final markdown payload.
 *
 * Section order:
 *   1. Title
 *   2. Disclaimer blockquote
 *   3. Intro paragraph
 *   4. Context (stack, architecture digest, schema digest)
 *   5. Conventions (lock body OR no-lock note)
 *   6. Build steps (numbered, tagged INFRA/CODE)
 *   7. Footer (generated_at)
 */
export function renderAiPromptsMarkdown(args: RenderArgs): string {
  const { context, llmOutput, generatedAt } = args;
  const sections: string[] = [];

  // ── 1. Title ────────────────────────────────────────────────────────
  sections.push(`# Build plan: ${context.blueprintTitle}`);

  // ── 2. Disclaimer ───────────────────────────────────────────────────
  sections.push(`> **Disclaimer:** ${AI_PROMPTS_DISCLAIMER}`);

  // ── 3. Intro ────────────────────────────────────────────────────────
  sections.push(
    [
      'This file is a sequenced build plan for an AI coding tool',
      '(Cursor, Claude Code, or GitHub Copilot Workspace). Each step',
      'is tagged **[INFRA]** (account setup / env vars / external',
      'configuration) or **[CODE]** (file creation / library wiring).',
      'Execute steps in order. Paste each step body into your AI tool',
      'as a separate prompt, or feed the whole file as context.',
    ].join(' '),
  );

  // ── 4. Context ──────────────────────────────────────────────────────
  sections.push('## 0 · Context');
  sections.push('### Stack');
  sections.push(renderStackTable(context));
  sections.push('### Architecture');
  sections.push('```');
  sections.push(context.workflowDigest);
  sections.push('```');
  if (context.databaseSchemaDigest) {
    sections.push('### Database schema (truncated)');
    sections.push('```');
    sections.push(context.databaseSchemaDigest);
    sections.push('```');
  }

  // ── 5. Conventions ──────────────────────────────────────────────────
  if (context.matchedConventionLock) {
    sections.push(
      `### Conventions ⟨${context.matchedConventionLock.displayName}⟩`,
    );
    sections.push(context.matchedConventionLock.body);
  } else {
    sections.push('### Conventions');
    sections.push(`> ${NO_CONVENTION_LOCK_NOTE}`);
  }

  // ── 6. Build steps ──────────────────────────────────────────────────
  sections.push('## 1 · Build steps');
  for (let i = 0; i < llmOutput.build_steps.length; i++) {
    const step = llmOutput.build_steps[i];
    sections.push(renderStep(i + 1, step));
  }

  // ── 7. Footer ───────────────────────────────────────────────────────
  sections.push('---');
  sections.push(`*Generated ${generatedAt}.*`);

  // Join with double-newline so each top-level section reads as its own
  // markdown block. Inside `renderStep` we already manage internal newlines.
  return sections.join('\n\n') + '\n';
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

function renderStackTable(ctx: AssembledContext): string {
  const rows = ctx.canonicalStack.map((entry) => {
    const docs = entry.documentation
      ? `[docs](${entry.documentation})`
      : '—';
    const flavour = entry.isCatalogTool ? entry.category : 'user-added';
    // Escape any pipe characters in the display name to keep the table valid.
    const name = entry.displayName.replace(/\|/g, '\\|');
    return `| ${name} | ${flavour} | ${docs} |`;
  });
  return ['| Tool | Category | Docs |', '|---|---|---|', ...rows].join('\n');
}

function renderStep(index: number, step: BuildStep): string {
  const tag = step.category === 'INFRA' ? '[INFRA]' : '[CODE]';
  // Heading: `### Step 3 [INFRA] — Set up Supabase project (tool: supabase)`
  const heading = `### Step ${index} ${tag} — ${step.title} \`(${step.tool_id})\``;
  return `${heading}\n\n${step.body}`;
}

/**
 * Derive a kebab-case filename slug from a blueprint title.
 *
 * Rules:
 *   - Lowercase, ASCII-letters + digits only
 *   - Multi-space / non-alphanumeric runs collapse to a single `-`
 *   - Strip leading + trailing `-`
 *   - Cap at 50 chars (trim trailing partial words)
 *   - Empty/falsy → `untitled-blueprint`
 *
 * Used by the client download handler to produce
 * `<slug>-ai-prompts.md`.
 */
export function deriveBlueprintSlug(title: string | null | undefined): string {
  if (!title) return 'untitled-blueprint';
  const cleaned = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length === 0) return 'untitled-blueprint';
  if (cleaned.length <= 50) return cleaned;
  // Trim at 50, then walk back to the last `-` so we don't cut a word.
  const trimmed = cleaned.slice(0, 50);
  const lastDash = trimmed.lastIndexOf('-');
  return lastDash > 20 ? trimmed.slice(0, lastDash) : trimmed;
}
