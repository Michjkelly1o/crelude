/**
 * Types for the Templates Collection.
 *
 * Templates are curated, pre-generated blueprints stored as TypeScript so they
 * can be edited, code-reviewed, and shipped with a deploy — no DB migrations
 * for each new template. See `docs/MAINTAINER_GUIDE.md` § Templates for the
 * authoring workflow.
 */

import type { HeroMetrics, WorkflowGraph, Blueprint } from '@/lib/types';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import type { DatabaseSchemaResponse } from '@/lib/database-schema/schemas';
import type { N8nPrimaryEntry } from '@/lib/n8n-scaffold/schemas';
import type { AiPromptPackCache } from '@/lib/ai-prompt-pack/schemas';
import type { CachedAlternative } from '@/lib/architecture-decisions/schemas';

/**
 * Bump when the Template shape changes so we can migrate old payloads.
 *
 * History:
 *   - `'1.0'` — initial release (executive blueprint, blind spots, time-to-MVP,
 *                hero metrics, workflow graph, optional DB schema + n8n scaffolds).
 *   - `'2.0'` — REQUIRED `architect_advisory` on body. Closes the gap where
 *                templates rendered with an empty advisory section while
 *                generated blueprints always populated one.
 *   - `'3.0'` — Optional `ai_prompts` + `architecture_decisions` on body.
 *                Templates can now ship pre-generated AI Prompts pack +
 *                Alternative-tools (ADR) entries so the user sees them
 *                instantly with zero LLM calls. Both fields are
 *                OPTIONAL — a 3.0 template without them just renders
 *                with those features disabled the same way 2.0 did, so
 *                older template files continue to validate cleanly
 *                while authors backfill the new content. The
 *                `aiPromptsEnabled` / `archDecisionsProps` gates in
 *                ResultTabs flip to enabled when the inline fields are
 *                present.
 */
export const TEMPLATE_SCHEMA_VERSION = '3.0' as const;

export interface TemplateMeta {
  /** Card / detail headline. */
  title: string;
  /** Sub-headline / one-sentence pitch shown on the card and details header. */
  description: string;
  /** Use-case tags for the filter dropdown (e.g. `'saas'`, `'ai'`, `'automation'`). */
  category_tags: string[];
  /**
   * Canonical stack — same shape the live pipeline uses. Drives the assembled
   * Financial Forecast / Recommended Stack / Docs sections.
   */
  canonical_stack: CanonicalStackEntry[];
  /**
   * Solid backdrop color for the card. Tailwind class or CSS color works (e.g.
   * `'bg-orange-200'` or `'#f5d0a9'`). Preview-image support is a v2.
   */
  accent: string;
  /**
   * Icon name (matches a `lucide-react` export, e.g. `'Building2'`, `'Sparkles'`).
   * Stored as a string so the Template object stays serializable across the
   * Server → Client component boundary (the detail page is server-rendered
   * and passes the template to a `'use client'` viewer).
   * The card resolves the name to a component via `TEMPLATE_ICONS` in
   * [TemplateCard](../../components/templates/TemplateCard.tsx). Add a new
   * entry to that map when a template needs an icon that isn't already in it.
   */
  icon: string;
}

export interface TemplateBody {
  /** Hand-written `## Executive Blueprint` body. */
  executive_blueprint_md: string;
  /**
   * Hand-written architect's note — REQUIRED on every template.
   *
   * MUST follow the v2 structured format the renderer's parser expects
   * (see `lib/pipeline/architect-note-parse.ts`). The parser populates
   * the "Recommended tools" + "Architectural rationale" cards INSIDE
   * the Architect's note section — same UI as generated blueprints.
   * Free-prose markdown drops to the legacy fallback (one big paragraph),
   * which is the bug the templates feature shipped with before 2026-06.
   *
   * REQUIRED SHAPE (sections MUST start with `##` at column 0):
   *
   *   ## Recommended tools
   *   Tool A · Tool B · Tool C · Tool D
   *
   *   ## Architectural rationale
   *   [3-6 sentences. Reference at least 2 specific tool choices and
   *    the alternative they beat. Explain scaling levers and swap
   *    conditions in prose, not bullets.]
   *
   *   ### In short
   *   [One-sentence punchline summarizing the swap decisions.]
   *
   * Authoring tips:
   * - Use a middle-dot separator (`·`) between tool names in the
   *   "Recommended tools" line. The parser collapses to whitespace,
   *   so commas / pipes / dots all work, but `·` matches the in-app
   *   visual convention from generated blueprints.
   * - Do NOT include `## Requested stack` — it's for the user-input
   *   path (generated blueprints) only. On templates, the renderer
   *   shows the recommended tools when requestedStack is null.
   * - Do NOT include `## What you asked for` or `## What we recommend`
   *   — those are legacy headers that drop the whole advisory to
   *   the legacy renderer.
   * - The `### In short` is optional but strongly recommended — it's
   *   the punchline most users skim first.
   */
  architect_advisory: string;
  /** Hand-written `## Technical Blind Spots` body. */
  technical_blind_spots_md: string;
  /** Hand-written `## Estimated Time-to-MVP` body (Sprint → Phase → tasks). */
  estimated_time_to_mvp_md: string;
  /** Optional per-tool sentences (keyed by catalog id) for the Recommended Stack. */
  tool_justifications?: Record<string, string>;
  /** Pre-computed hero metric cards (complexity, total cost, blind-spot count). */
  hero_metrics: HeroMetrics;
  /** Hand-crafted workflow graph (primary nodes + tool nodes + edges). */
  workflow_graph: WorkflowGraph;
  /**
   * Hand-authored database schema for the template's stack. Required ONLY if
   * the canonical_stack includes a tool with a `schema-*` capability tag —
   * `hasAnyDatabaseSchemaCapability(meta.canonical_stack)` answers this.
   *
   * Why hand-authored (not generated): templates are curated, frozen-forever
   * content. Calling OpenAI per template visit would make every page paint
   * cost money AND vary across sessions, violating the "consistent results"
   * principle. The schema sits in code review with the rest of the template.
   *
   * The shape is a discriminated union by `capability`; pick the variant
   * matching the canonical_stack:
   *   - `schema-sql`    → `{ capability: 'schema-sql', sql, prisma }`
   *   - `schema-nosql`  → `{ capability: 'schema-nosql', rules, json_structure }`
   *   - `schema-custom` → `{ capability: 'schema-custom', proprietary, json_structure }`
   */
  database_schema?: DatabaseSchemaResponse;
  /**
   * Hand-authored n8n workflow scaffolds — keyed by the primary node id
   * (from `workflow_graph.nodes`) that has n8n in its dependency tools.
   *
   * Same authoring principle as `database_schema`: templates are frozen-
   * forever content. Calling OpenAI per template visit would cost money
   * AND produce different output across sessions, breaking the consistency
   * contract. The scaffold sits in code review with the rest of the body.
   *
   * Shape per entry (defined in `lib/n8n-scaffold/schemas.ts`):
   *   {
   *     parent: {
   *       schema_version: 1,
   *       n8n_json: { nodes, connections },
   *       instructional_markdown: string,
   *       generated_at: string,  // ISO timestamp, use a deterministic value
   *     },
   *     sub_workflows: {
   *       [executeWorkflowNodeId]: { same shape as parent }
   *     }
   *   }
   *
   * Authoring tips:
   *   - Use `'2026-01-01T00:00:00.000Z'` (or any fixed ISO) for `generated_at`
   *     so SSR/CSR stays deterministic.
   *   - Sub-workflows are OPTIONAL — author only the ones you want users to
   *     see drill-down for. The modal's "Generate" button on un-authored
   *     anchors is currently a no-op in template mode; a future template
   *     polish item would disable/hide it explicitly.
   *   - When the canonical_stack doesn't include n8n, omit this field
   *     entirely — there's no primary that can carry the trigger anyway.
   */
  n8n_scaffolds?: Record<string, N8nPrimaryEntry>;
  /**
   * Hand-authored (or batch-script-generated) AI Prompts pack —
   * frozen-forever content that the modal renders instantly without an
   * LLM call. Mirrors the L2 `aiPromptPackCacheZod` shape so the same
   * cache hook code path can serve it directly: the hook just needs
   * `{ markdown, matched_convention_lock_id, generated_at }` to
   * populate its `{ status: 'success', ... }` state.
   *
   * Why hand-authored / pre-generated: templates are curated, frozen-
   * forever content. Calling OpenAI per template visit would cost
   * money on every page paint AND vary across sessions, violating the
   * "consistent results" principle that motivated the inline DB
   * schema + n8n scaffold paths above. The pack sits in code review
   * with the rest of the body.
   *
   * Authoring tips:
   *   - Use a deterministic ISO string for `generated_at` (e.g.
   *     `'2026-01-01T00:00:00.000Z'`) so SSR/CSR matches.
   *   - `matched_convention_lock_id` mirrors the live-blueprint flow:
   *     set it to the catalog convention lock id whose conventions
   *     the build steps reference (e.g. `'nextjs-app-router-2026'`),
   *     or `null` when no specific lock applies. The renderer ignores
   *     it after the post-Phase-1 redesign — kept here for parity
   *     with generated blueprints + future tooling.
   *   - When the canonical_stack is empty or the template has no
   *     coding-buildable component, omit this field entirely; the
   *     AI Prompts button stays hidden in template mode without it.
   */
  ai_prompts?: AiPromptPackCache;
  /**
   * Hand-authored Alternative-tools (ADR) entries, keyed by the
   * incumbent tool_id in the canonical_stack. Each entry is a flat
   * array of 1-4 cached alternatives — same shape the
   * `architecture_decisions_cache` column ships per blueprint, but
   * pre-frozen here.
   *
   * Same authoring principle as `database_schema` / `n8n_scaffolds` /
   * `ai_prompts`: avoid per-visit LLM calls; keep content
   * deterministic and code-reviewable.
   *
   * Authoring tips:
   *   - Use the CATEGORY_LABELS / catalog.tierBadge values exposed by
   *     `lib/catalog/types.ts` for `category_label` and `tier_badge`
   *     so the template card surfaces match the Recommended Stack
   *     card pixel-for-pixel (Phase 4 of the audit-rewrite work).
   *   - Skip tools whose `tool_id` is NOT in the catalog (custom-
   *     named entries like `'Liveblocks'` that the canonical_stack
   *     accepts as `StackCustomTool`). The ADR side panel doesn't
   *     show a card without alternatives anyway, and writing fake
   *     alternatives for a custom tool risks misinforming users.
   *   - Tradeoffs must be 20-120 chars each (enforced by
   *     `cachedAlternativeZod.tradeoff`). Same length contract as
   *     the live API output so the panel layout doesn't shift
   *     between template view and post-regen view.
   *   - 1-4 alternatives per tool (enforced by
   *     `architectureDecisionsCacheEntryZod.alternatives`).
   */
  architecture_decisions?: Record<string, CachedAlternative[]>;
}

export interface Template {
  template_id: string;
  schema_version: typeof TEMPLATE_SCHEMA_VERSION;
  meta: TemplateMeta;
  body: TemplateBody;
}

/** Row stored in Supabase `saved_templates` for the signed-in user's bookmarks. */
export interface SavedTemplate {
  user_id: string;
  template_id: string;
  created_at: string;
}

/** Blueprint-shaped object the read-only viewer consumes (same shape ResultTabs renders). */
export type TemplateBlueprint = Blueprint;
