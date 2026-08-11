/**
 * Locks in the contract for the templates-side pre-frozen ADR map:
 *   - Every template ships a populated `body.architecture_decisions`
 *     unless the canonical_stack contains zero clustered tools (which
 *     never happens with the current 10 templates).
 *   - Each tool's alternatives parse cleanly against the L2
 *     `CachedAlternative` shape — same parser the side panel consumes.
 *   - Tradeoff length stays within the 20-120 char bound the live
 *     route enforces, so the side panel layout doesn't shift between
 *     template view and post-regen view.
 *   - Every alternative resolves to a live catalog row (`docs_url`,
 *     `category_label`, `tier_badge` non-null when the catalog has
 *     them) so the panel renders the same chips a generated blueprint
 *     would render.
 *   - No incumbent ships its own id as an alternative (defense against
 *     a future tradeoff-bank typo).
 */
import { describe, expect, it } from 'vitest';
// Import via the server-only lookup module so its module-load post-
// processor runs and populates `body.architecture_decisions` on every
// template before the tests read them.
import { getAllTemplates } from '@/lib/templates/lookup';
import { cachedAlternativeZod } from '@/lib/architecture-decisions/schemas';
import { expandCanonicalStackEntries } from '@/lib/schemas/project-plan';

const TEMPLATES = getAllTemplates();

describe('templates × Alternative-tools (ADR)', () => {
  it('every template has a populated body.architecture_decisions', () => {
    for (const t of TEMPLATES) {
      expect(t.body.architecture_decisions, `template ${t.template_id}`).toBeDefined();
      expect(Object.keys(t.body.architecture_decisions ?? {}).length).toBeGreaterThan(0);
    }
  });

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — every alternative parses against the cached-alternative schema',
    (_id, template) => {
      const adrs = template.body.architecture_decisions ?? {};
      for (const [incumbentId, alternatives] of Object.entries(adrs)) {
        expect(alternatives.length).toBeGreaterThanOrEqual(1);
        expect(alternatives.length).toBeLessThanOrEqual(4);
        for (const alt of alternatives) {
          const parsed = cachedAlternativeZod.safeParse(alt);
          expect(
            parsed.success,
            `${template.template_id}.${incumbentId}: ${alt.tool_id} — ${parsed.success ? '' : JSON.stringify(parsed.error.issues)}`,
          ).toBe(true);
          // Tradeoff bounds.
          expect(alt.tradeoff.length).toBeGreaterThanOrEqual(20);
          expect(alt.tradeoff.length).toBeLessThanOrEqual(120);
          // Self-reference guard.
          expect(alt.tool_id).not.toBe(incumbentId);
          // Catalog-backed chips populated.
          expect(alt.display_name.length).toBeGreaterThan(0);
          expect(alt.category_label).toBeTruthy();
          expect(alt.tier_badge).toBeTruthy();
        }
      }
    },
  );

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — every incumbent in the ADR map is in the template canonical_stack',
    (_id, template) => {
      const { catalogIds } = expandCanonicalStackEntries(
        template.meta.canonical_stack,
      );
      const stackSet = new Set(catalogIds);
      for (const incumbentId of Object.keys(template.body.architecture_decisions ?? {})) {
        expect(stackSet.has(incumbentId), `${template.template_id}: ${incumbentId} not in stack`).toBe(true);
      }
    },
  );

  it.each(TEMPLATES.map((t) => [t.template_id, t] as const))(
    '%s — ADR output is deterministic across rebuilds',
    async (_id, template) => {
      const { buildTemplateArchDecisions } = await import(
        '@/lib/templates/arch-decisions-builder'
      );
      const a = buildTemplateArchDecisions(template);
      const b = buildTemplateArchDecisions(template);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    },
  );
});
