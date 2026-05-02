/**
 * Deterministic acceptance: resolver + rule engine + note (no LLM).
 * Fixtures: `tests/fixtures/architect-note-acceptance.prompts.json`
 */
import { describe, expect, it } from 'vitest';

import {
  displayLabelsForRequestedToolsRaw,
  resolveRequestedToolsRaw,
} from '@/lib/catalog/normalize-stack';
import { getToolById } from '@/lib/catalog/lookup';
import { composeDeterministicArchitectNote } from '@/lib/pipeline/architect-note';
import { evaluateArchitectRules } from '@/lib/pipeline/architect-rules';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import { isCatalogStackIdEntry } from '@/lib/schemas/project-plan';

import fixtures from './fixtures/architect-note-acceptance.prompts.json';

type Expected = {
  mustInclude?: string[];
  mustExclude?: string[];
  atMostOneOf?: string[][];
  noteContains?: string[];
  noteExcludes?: string[];
  maxIdCount?: Record<string, number>;
  maxCategoryCount?: Record<string, number>;
  maxPaymentCount?: number;
  eventsMin?: number;
};

type Fixture = {
  id: string;
  userPrompt: string;
  primaryGoal: string;
  requested_tools_raw: string[];
  expected: Expected;
};

function catalogIds(stack: CanonicalStackEntry[]): string[] {
  return stack.filter(isCatalogStackIdEntry);
}

describe('architect acceptance fixtures', () => {
  const cases = fixtures as unknown as Fixture[];
  expect(cases.length).toBeGreaterThanOrEqual(20);

  for (const f of cases) {
    it(f.id, () => {
      const { entries, unresolvedMentions, trace } = resolveRequestedToolsRaw(
        f.requested_tools_raw,
        {
          userPrompt: f.userPrompt,
          isValidRequest: true,
          extraDropped: [],
        }
      );

      expect(
        unresolvedMentions,
        `${f.id}: unresolved ${JSON.stringify(unresolvedMentions)} — adjust requested_tools_raw (trace: ${JSON.stringify(trace)})`
      ).toEqual([]);

      const explicit = entries;
      const { stack: final, flags, events } = evaluateArchitectRules(
        f.userPrompt,
        f.primaryGoal,
        explicit
      );
      const ids = catalogIds(final);
      const ex = f.expected;

      for (const id of ex.mustInclude ?? []) {
        expect(ids, f.id).toContain(id);
      }
      for (const id of ex.mustExclude ?? []) {
        expect(ids, f.id).not.toContain(id);
      }
      for (const pair of ex.atMostOneOf ?? []) {
        const present = pair.filter((id) => ids.includes(id));
        expect(present.length, f.id).toBeLessThanOrEqual(1);
      }
      if (ex.maxPaymentCount != null) {
        const n = ids.filter((id) => getToolById(id)?.category === 'payments').length;
        expect(n, f.id).toBe(ex.maxPaymentCount);
      }
      if (ex.maxIdCount) {
        for (const [id, max] of Object.entries(ex.maxIdCount)) {
          expect(ids.filter((x) => x === id).length, f.id).toBeLessThanOrEqual(max);
        }
      }
      if (ex.maxCategoryCount) {
        for (const [cat, max] of Object.entries(ex.maxCategoryCount)) {
          const n = ids.filter((id) => getToolById(id)?.category === cat).length;
          expect(n, f.id).toBeLessThanOrEqual(max);
        }
      }
      if (ex.eventsMin != null) {
        expect(events.length, f.id).toBeGreaterThanOrEqual(ex.eventsMin);
      }

      const labels =
        f.requested_tools_raw.length > 0
          ? displayLabelsForRequestedToolsRaw(f.requested_tools_raw)
          : undefined;
      const note = composeDeterministicArchitectNote(explicit, final, flags, [], events, labels);

      if (ex.noteContains) {
        expect(note, f.id).not.toBeNull();
        for (const s of ex.noteContains) {
          expect(note!.toLowerCase(), f.id).toContain(s.toLowerCase());
        }
      }
      if (ex.noteExcludes && note) {
        for (const s of ex.noteExcludes) {
          expect(note.toLowerCase(), f.id).not.toContain(s.toLowerCase());
        }
      }
    });
  }
});
