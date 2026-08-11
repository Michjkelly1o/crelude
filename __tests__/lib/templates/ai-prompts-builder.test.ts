/**
 * Locks in the contract for the templates-side pre-generated AI Prompts pack:
 *   - Every template ships a populated `body.ai_prompts`.
 *   - The pack parses cleanly against the L2 cache parser the hook
 *     (`useAiPromptsCache`) consumes — no schema-version drift, no
 *     missing fields.
 *   - The rendered build_steps satisfy the live safety contract from
 *     `lib/ai-prompt-pack/schemas.ts` (no banned terms, at least one
 *     INFRA + CODE, no consecutive `(tool_id, category)` duplicates,
 *     tool_ids are in the template's canonical_stack or `custom:`).
 *   - Markdown has the same top-level structure the runtime renderer
 *     emits (`# Build plan:`, `## 0 · Context`, `## 1 · Build steps`).
 *
 * If a template author adds a new tool to a canonical_stack that the
 * builder doesn't know about, these tests will FAIL — driving the
 * authoring decision to either add a per-tool factory or rely on the
 * generic-category fallback.
 */
import { describe, expect, it } from 'vitest';
// Import via the server-only lookup module so its module-load post-
// processor runs and populates `body.ai_prompts` on every template
// before the tests read them. Importing `data.ts` directly would miss
// the population step (which lives in lookup.ts to keep data.ts client-safe).
import { getAllTemplates } from '@/lib/templates/lookup';
import { parseAiPromptPackCache } from '@/lib/ai-prompt-pack/schemas';
import { buildStepsForTemplate } from '@/lib/templates/ai-prompts-build-steps';
import { expandCanonicalStackEntries } from '@/lib/schemas/project-plan';

const TEMPLATES = getAllTemplates();

describe('templates × AI Prompts pack', () => {
  it('every template has a populated body.ai_prompts', () => {
    for (const t of TEMPLATES) {
      expect(t.body.ai_prompts, `template ${t.template_id}`).toBeDefined();
    }
  });

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — L2 cache parser accepts the pack',
    (_id, template) => {
      const parsed = parseAiPromptPackCache(template.body.ai_prompts);
      expect(parsed).not.toBeNull();
      expect(parsed?.markdown.length).toBeGreaterThan(500);
      expect(parsed?.generated_at).toBe('2026-01-01T00:00:00.000Z');
    },
  );

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — markdown includes the canonical sections',
    (_id, template) => {
      const md = template.body.ai_prompts?.markdown ?? '';
      expect(md).toContain(`# Build plan: ${template.meta.title}`);
      expect(md).toContain('> **Disclaimer:**');
      expect(md).toContain('## 0 · Context');
      expect(md).toContain('### Stack');
      expect(md).toContain('### Architecture');
      expect(md).toContain('## 1 · Build steps');
      expect(md).toMatch(/\*Generated 2026-01-01T00:00:00\.000Z\.\*\n$/);
    },
  );

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — build_steps satisfy the live safety contract',
    (_id, template) => {
      const steps = buildStepsForTemplate(template);
      expect(steps.length).toBeGreaterThan(0);

      // tool_id allow-list: catalog ids in canonical_stack OR `custom:<label>`
      const { catalogIds, customTools } = expandCanonicalStackEntries(
        template.meta.canonical_stack,
      );
      const allowed = new Set<string>(catalogIds);
      for (const c of customTools) allowed.add(`custom:${c.name}`);

      let hasInfra = false;
      let hasCode = false;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        if (s.category === 'INFRA') hasInfra = true;
        if (s.category === 'CODE') hasCode = true;
        const isCustomFreeForm = /^custom:[A-Za-z0-9._@\- ]{1,100}$/.test(s.tool_id);
        const ok = allowed.has(s.tool_id) || isCustomFreeForm;
        expect(ok, `${template.template_id} step ${i}: tool_id ${s.tool_id}`).toBe(true);

        // Body length bounds (matches schemas.ts).
        expect(s.body.length).toBeGreaterThanOrEqual(50);
        expect(s.body.length).toBeLessThanOrEqual(2000);
        expect(s.title.length).toBeGreaterThanOrEqual(5);
        expect(s.title.length).toBeLessThanOrEqual(120);

        // Banned internal terms.
        const banned = [
          'the llm',
          'the model',
          'our recommendation engine',
          'recommendation engine',
          'our catalog',
          'the catalog',
          'candidate pool',
          'filtered pool',
          'candidate set',
          'alternatives library',
          'scoring rules',
          'fuzzy match',
          'rule profile',
        ];
        const lower = s.body.toLowerCase();
        for (const term of banned) {
          expect(lower, `${template.template_id} step ${i} body`).not.toContain(term);
        }

        // No consecutive (tool_id, category) duplicates.
        if (i > 0) {
          const prev = steps[i - 1];
          const dup = prev.tool_id === s.tool_id && prev.category === s.category;
          expect(dup, `${template.template_id} consecutive duplicate at step ${i}`).toBe(false);
        }
      }
      expect(hasInfra, `${template.template_id} missing INFRA step`).toBe(true);
      expect(hasCode, `${template.template_id} missing CODE step`).toBe(true);
    },
  );

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — pack output is deterministic across rebuilds',
    async (_id, template) => {
      const { buildTemplateAiPromptsPack } = await import(
        '@/lib/templates/ai-prompts-builder'
      );
      const a = buildTemplateAiPromptsPack(template, '2026-01-01T00:00:00.000Z');
      const b = buildTemplateAiPromptsPack(template, '2026-01-01T00:00:00.000Z');
      expect(a.markdown).toBe(b.markdown);
      expect(a.matched_convention_lock_id).toBe(b.matched_convention_lock_id);
    },
  );
});
