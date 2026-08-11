/**
 * End-to-end smoke for the templates pipeline.
 *
 * Exercises the exact server-side path the route handler runs at
 * request time:
 *
 *   page.tsx
 *     ├─ getTemplateById(id)                  ← reads TEMPLATES (post-processor populates ai_prompts + ADR)
 *     └─ buildTemplateBlueprint(template)     ← assembles the Blueprint shell ResultTabs consumes
 *
 * If any of the 10 templates throws, this fails BEFORE the user hits the URL.
 * If the post-processor wiring breaks (e.g. ai_prompts ends up undefined),
 * this fails too.
 *
 * Browser-level testing (Clerk auth + React rendering) is gated by a
 * sign-in flow; this test is the closest pure-Node equivalent and the
 * cheapest regression net.
 */
import { describe, expect, it } from 'vitest';
import {
  buildTemplateBlueprint,
  getAllTemplates,
  getTemplateById,
} from '@/lib/templates/lookup';

describe('templates × end-to-end assembly', () => {
  const allTemplates = getAllTemplates();

  it('every template id resolves via getTemplateById', () => {
    for (const t of allTemplates) {
      expect(getTemplateById(t.template_id)).not.toBeNull();
    }
    expect(getTemplateById('does-not-exist')).toBeNull();
  });

  it.each(allTemplates.map((t) => [t.template_id, t] as const))(
    '%s — buildTemplateBlueprint returns a populated Blueprint',
    (_id, template) => {
      const bp = buildTemplateBlueprint(template);
      expect(bp).toBeDefined();
      expect(bp.id).toBeTruthy();
      expect(bp.title).toBe(template.meta.title);
      expect(bp.text_result.length).toBeGreaterThan(500);
    },
  );

  it.each(allTemplates.map((t) => [t.template_id, t] as const))(
    '%s — the assembled template carries the inline AI Prompts pack',
    (_id, template) => {
      expect(template.body.ai_prompts).toBeDefined();
      expect(template.body.ai_prompts?.markdown).toContain(
        `# Build plan: ${template.meta.title}`,
      );
    },
  );

  it.each(allTemplates.map((t) => [t.template_id, t] as const))(
    '%s — the assembled template carries the inline ADR map',
    (_id, template) => {
      expect(template.body.architecture_decisions).toBeDefined();
      const adrs = template.body.architecture_decisions ?? {};
      expect(Object.keys(adrs).length).toBeGreaterThan(0);
    },
  );
});
