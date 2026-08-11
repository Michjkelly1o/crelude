/**
 * Deterministic AI Prompts pack renderer for the Templates Collection.
 *
 * Pure function. Takes a `Template` and emits an `AiPromptPackCache`
 * with the SAME markdown shape `renderAiPromptsMarkdown` produces for
 * live-generated blueprints — so the template viewer and the modal
 * render an identical layout.
 *
 * Why a deterministic renderer (instead of hand-authored markdown):
 *   - 10 × ~10KB hand-authored markdown would drift the moment a
 *     template author edits `canonical_stack`, `workflow_graph`, or
 *     `database_schema`. The pack would silently mention tools that
 *     are no longer in the stack.
 *   - This renderer reads ONLY the existing fields. Template author
 *     edits canonical_stack → the pack auto-rebuilds at module load.
 *   - Output is byte-identical across processes — module-load side
 *     effect, runs once per Node start, no per-visit cost.
 *
 * Server-only: imports the catalog (`getToolByIdFull`) and the
 * convention-loader (which reads from disk). Both already gate behind
 * `'server-only'`.
 *
 * See [docs/Feature-Specification-AI-Prompts.md](../../docs/Feature-Specification-AI-Prompts.md)
 * § 9 + § 10.4 for the live-flow shape this mirrors.
 */
import 'server-only';

import { AI_PROMPTS_DISCLAIMER, NO_CONVENTION_LOCK_NOTE } from '@/lib/ai-prompt-pack/copy';
import { matchLock } from '@/lib/ai-prompt-pack/convention-loader';
import {
  AI_PROMPT_PACK_SCHEMA_VERSION,
  type AiPromptPackCache,
  type BuildStep,
} from '@/lib/ai-prompt-pack/schemas';
import { getToolByIdFull } from '@/lib/catalog/lookup-server';
import {
  expandCanonicalStackEntries,
  isStackCustomToolEntry,
  type StackCustomTool,
} from '@/lib/schemas/project-plan';
import type { WorkflowGraph } from '@/lib/types';
import type { Template } from './types';
import { buildStepsForTemplate } from './ai-prompts-build-steps';

const SCHEMA_DIGEST_CAP = 2000;

/**
 * Build the frozen AI Prompts cache entry for a template.
 *
 * Pure. Safe to call at module load.
 */
export function buildTemplateAiPromptsPack(
  template: Template,
  generatedAt: string,
): AiPromptPackCache {
  const steps = buildStepsForTemplate(template);
  const matchedLock = matchLock(catalogIdsOf(template));

  const markdown = renderMarkdown({
    template,
    steps,
    matchedLockId: matchedLock?.id ?? null,
    matchedLockDisplayName: matchedLock?.displayName ?? null,
    matchedLockBody: matchedLock?.body ?? null,
    generatedAt,
  });

  return {
    schema_version: AI_PROMPT_PACK_SCHEMA_VERSION,
    generated_at: generatedAt,
    matched_convention_lock_id: matchedLock?.id ?? null,
    markdown,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Markdown composition — mirrors `lib/ai-prompt-pack/markdown.ts` exactly
// ─────────────────────────────────────────────────────────────────────────────

function renderMarkdown(args: {
  template: Template;
  steps: BuildStep[];
  matchedLockId: string | null;
  matchedLockDisplayName: string | null;
  matchedLockBody: string | null;
  generatedAt: string;
}): string {
  const { template, steps, matchedLockDisplayName, matchedLockBody, generatedAt } = args;
  const sections: string[] = [];

  // ── 1. Title ────────────────────────────────────────────────────────
  sections.push(`# Build plan: ${template.meta.title}`);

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
  sections.push(renderStackTable(template));

  sections.push('### Architecture');
  sections.push('```');
  sections.push(compressWorkflowGraph(template.body.workflow_graph));
  sections.push('```');

  const schemaDigest = digestSchema(template);
  if (schemaDigest) {
    sections.push('### Database schema (truncated)');
    sections.push('```');
    sections.push(schemaDigest);
    sections.push('```');
  }

  // ── 5. Conventions ──────────────────────────────────────────────────
  if (matchedLockBody && matchedLockDisplayName) {
    sections.push(`### Conventions ⟨${matchedLockDisplayName}⟩`);
    sections.push(matchedLockBody);
  } else {
    sections.push('### Conventions');
    sections.push(`> ${NO_CONVENTION_LOCK_NOTE}`);
  }

  // ── 6. Build steps ──────────────────────────────────────────────────
  sections.push('## 1 · Build steps');
  for (let i = 0; i < steps.length; i++) {
    sections.push(renderStep(i + 1, steps[i]));
  }

  // ── 7. Footer ───────────────────────────────────────────────────────
  sections.push('---');
  sections.push(`*Generated ${generatedAt}.*`);

  return sections.join('\n\n') + '\n';
}

function renderStep(index: number, step: BuildStep): string {
  const tag = step.category === 'INFRA' ? '[INFRA]' : '[CODE]';
  const heading = `### Step ${index} ${tag} — ${step.title} \`(${step.tool_id})\``;
  return `${heading}\n\n${step.body}`;
}

function renderStackTable(template: Template): string {
  const { catalogIds, customTools } = expandCanonicalStackEntries(
    template.meta.canonical_stack,
  );
  const rows: string[] = [];

  for (const id of catalogIds) {
    const tool = getToolByIdFull(id);
    if (!tool) continue; // catalog drift — silently drop
    const docs = tool.documentation
      ? `[docs](${tool.documentation})`
      : '—';
    const name = tool.displayName.replace(/\|/g, '\\|');
    rows.push(`| ${name} | ${tool.category} | ${docs} |`);
  }

  for (const custom of customTools) {
    const name = (custom as StackCustomTool).name.replace(/\|/g, '\\|');
    rows.push(`| ${name} | user-added | — |`);
  }

  return ['| Tool | Category | Docs |', '|---|---|---|', ...rows].join('\n');
}

/**
 * Same compaction the runtime context.ts uses, copy-pasted for module-
 * boundary cleanliness (templates layer must not import server-only
 * runtime internals like `lib/ai-prompt-pack/context.ts`, which is
 * route-scoped). Tested against the same fixtures.
 */
function compressWorkflowGraph(graph: WorkflowGraph): string {
  if (!graph || (graph.nodes.length === 0 && graph.edges.length === 0)) {
    return '(no workflow)';
  }
  const lines: string[] = [];
  lines.push('NODES:');
  for (const n of graph.nodes) {
    const label = (n.data?.label ?? '').trim() || '(unlabeled)';
    const role = n.role ?? 'primary';
    const subtext = (n.data?.subtext ?? '').trim();
    lines.push(`  ${n.id}: "${label}" [role=${role}]${subtext ? ` — ${subtext}` : ''}`);
  }
  if (graph.edges.length > 0) {
    lines.push('EDGES:');
    for (const e of graph.edges) {
      const kind = e.kind ?? 'flow';
      const slot = e.dependency_slot ? `, slot=${e.dependency_slot}` : '';
      const lbl = e.label ? `, label="${e.label}"` : '';
      lines.push(`  ${e.source} → ${e.target} [kind=${kind}${slot}${lbl}]`);
    }
  }
  return lines.join('\n');
}

/**
 * Pull a representative schema snippet from `template.body.database_schema`,
 * mirroring `digestDatabaseSchemaCache` in the runtime context.ts.
 */
function digestSchema(template: Template): string | null {
  const schema = template.body.database_schema;
  if (!schema) return null;
  if (schema.capability === 'schema-sql' && typeof schema.sql === 'string') {
    return truncate(schema.sql, SCHEMA_DIGEST_CAP);
  }
  if (schema.capability === 'schema-nosql' && typeof schema.rules === 'string') {
    return truncate(schema.rules, SCHEMA_DIGEST_CAP);
  }
  if (schema.capability === 'schema-custom' && typeof schema.proprietary === 'string') {
    return truncate(schema.proprietary, SCHEMA_DIGEST_CAP);
  }
  return null;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max)}\n…(truncated — full schema available in the user's blueprint)`;
}

function catalogIdsOf(template: Template): string[] {
  const { catalogIds } = expandCanonicalStackEntries(template.meta.canonical_stack);
  return catalogIds;
}

// Re-export for caller convenience.
export { isStackCustomToolEntry };
