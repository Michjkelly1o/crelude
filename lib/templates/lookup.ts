/**
 * Template lookup + Blueprint assembly.
 *
 * Templates store only the hand-written narrative sections (Executive Blueprint,
 * Technical Blind Spots, Estimated Time-to-MVP) plus the workflow graph and
 * hero metrics. The deterministic Financial Forecast, Recommended Stack and
 * Docs & Learning Path sections are computed from the canonical_stack using
 * the SAME helpers the live generation pipeline uses — so we never duplicate
 * pricing or docs in template authoring.
 *
 * SERVER-ONLY. This module runs the AI Prompts + ADR post-processors at
 * load time, which pull in `node:fs` via `@/lib/catalog/data` and the
 * convention-loader. A client import would either fail the build with a
 * "chunking context does not support external modules (node:fs)" error
 * (best case) or drag the full catalog + fs-using loaders into the
 * client bundle (worst case). The `server-only` guard makes any client
 * import a clear build-time error pointing back to this file.
 */
import 'server-only';

import {
  injectAssembledStackSections,
  ensureDocsLearningPathSection,
} from '@/lib/pipeline/assemble-markdown';
import type { Blueprint } from '@/lib/types';
import { TEMPLATES } from '@/lib/templates/data';
import type { Template } from '@/lib/templates/types';
import { hasAnyDatabaseSchemaCapability } from '@/lib/catalog/database-schema-capabilities';
import { buildTemplateAiPromptsPack } from '@/lib/templates/ai-prompts-builder';
import { buildTemplateArchDecisions } from '@/lib/templates/arch-decisions-builder';

/** Stable timestamp so SSR/CSR don't disagree and React keys stay deterministic. */
const TEMPLATE_TIMESTAMP = '2026-01-01T00:00:00.000Z';

/**
 * Module-load side effect — populates `body.ai_prompts` +
 * `body.architecture_decisions` on every template by reading their
 * existing `canonical_stack` + `workflow_graph` + `database_schema`.
 * Hand-authored values win (escape hatch for template authors).
 *
 * Lives in `lookup.ts` (NOT `data.ts`) because the builders pull
 * `node:fs` via the catalog + convention-loader chain. `data.ts` is
 * imported by the `/templates` list page which is `'use client'` —
 * keeping it free of server-only deps preserves the dual-environment
 * import contract (client list page reads meta cleanly, server detail
 * page reads inline data via `getTemplateById` below).
 */
const TEMPLATE_AI_PROMPTS_GENERATED_AT = '2026-01-01T00:00:00.000Z';
for (const template of TEMPLATES) {
  if (!template.body.ai_prompts) {
    template.body.ai_prompts = buildTemplateAiPromptsPack(
      template,
      TEMPLATE_AI_PROMPTS_GENERATED_AT,
    );
  }
  if (!template.body.architecture_decisions) {
    const adrs = buildTemplateArchDecisions(template);
    // Skip the assignment when the builder returns an empty record —
    // an empty inline map would still trigger the L1-hydration path
    // and is a tiny lie about coverage.
    if (Object.keys(adrs).length > 0) {
      template.body.architecture_decisions = adrs;
    }
  }
}

export function getAllTemplates(): Template[] {
  return TEMPLATES;
}

export function getTemplateById(id: string): Template | null {
  return TEMPLATES.find((t) => t.template_id === id) ?? null;
}

/**
 * Assemble a Template into a Blueprint-shaped object so the existing ResultTabs
 * (text + workflow view, export PDF/PNG, hero metrics) renders it unchanged.
 */
export function buildTemplateBlueprint(t: Template): Blueprint {
  const base = [
    t.body.executive_blueprint_md.trim(),
    t.body.technical_blind_spots_md.trim(),
    t.body.estimated_time_to_mvp_md.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');

  // Reuses the live-pipeline assembly so Financial Forecast / Recommended Stack
  // / Docs are computed deterministically from the catalog — never duplicated
  // in template authoring, always in sync with pricing changes.
  const withSections = injectAssembledStackSections(
    base,
    t.meta.canonical_stack,
    t.body.tool_justifications ?? {}
  );
  const text_result = ensureDocsLearningPathSection(withSections, t.meta.canonical_stack);

  return {
    id: `template:${t.template_id}`,
    session_id: 'template',
    title: t.meta.title,
    input_text: '',
    comfort_level: 'visual',
    primary_goal: 'personal',
    text_result,
    hero_metrics: t.body.hero_metrics,
    // Templates 2026-06 fix — used to hardcode `null`, which silently dropped
    // the architect's note section on every template render. Now passes the
    // required `body.architect_advisory` through unchanged. The renderer
    // (ResultTabs) treats this identically to a generated blueprint's advisory.
    architect_advisory: t.body.architect_advisory,
    workflow_json: t.body.workflow_graph,
    is_starred: false,
    is_valid: true,
    rejection_message: null,
    // Derived from the template's canonical_stack so authors don't have to
    // remember to flip a flag — single source of truth (spec § 8.6).
    requires_database: hasAnyDatabaseSchemaCapability(t.meta.canonical_stack),
    canonical_stack: t.meta.canonical_stack,
    created_at: TEMPLATE_TIMESTAMP,
    updated_at: TEMPLATE_TIMESTAMP,
  };
}
