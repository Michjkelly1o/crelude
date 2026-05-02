import { describe, expect, it } from 'vitest';

import {
  ARCHITECT_ADVISORY_MAX_CHARS,
  architectAdvisoryFieldSchema,
  techBlueprintResponseSchema,
} from '@/lib/schemas/blueprint';

const goldenValidResponse = {
  is_valid_architecture_request: true,
  blueprint_title: 'Golden',
  rejection_message: null,
  architect_advisory: null,
  hero_metrics: {
    complexity: { label: 'Complexity', value: 'Low' as const },
    total_mvp_cost: { label: 'Cost', value: '~$0' },
    blind_spots: { label: 'Blind spots', value: '0' },
  },
  breakdown_markdown: '## Executive Blueprint\n\nTest.',
  workflow_graph: {
    nodes: [
      {
        id: 'p1',
        data: { label: 'Start', subtext: 'MVP' },
        type: 'input' as const,
        role: 'primary' as const,
      },
    ],
    edges: [],
  },
};

describe('techBlueprintResponseSchema (golden fixture)', () => {
  it('accepts a minimal valid success payload', () => {
    const r = techBlueprintResponseSchema.safeParse(goldenValidResponse);
    expect(r.success).toBe(true);
  });

  it('rejects success without hero_metrics', () => {
    const bad = {
      ...goldenValidResponse,
      hero_metrics: null,
    };
    const r = techBlueprintResponseSchema.safeParse(bad);
    expect(r.success).toBe(false);
  });

  it('rejects out-of-scope with non-null hero_metrics', () => {
    const bad = {
      is_valid_architecture_request: false,
      blueprint_title: null,
      rejection_message: 'No.',
      architect_advisory: null,
      hero_metrics: goldenValidResponse.hero_metrics,
      breakdown_markdown: null,
      workflow_graph: null,
    };
    const r = techBlueprintResponseSchema.safeParse(bad);
    expect(r.success).toBe(false);
  });

  it('truncates oversized architect_advisory instead of failing validation', () => {
    const longNote = `a`.repeat(ARCHITECT_ADVISORY_MAX_CHARS + 500);
    const r = techBlueprintResponseSchema.safeParse({
      ...goldenValidResponse,
      architect_advisory: longNote,
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.architect_advisory?.length).toBe(ARCHITECT_ADVISORY_MAX_CHARS);
    }
  });
});

describe('architectAdvisoryFieldSchema', () => {
  it('coerces non-string to null', () => {
    const r = architectAdvisoryFieldSchema.safeParse({ foo: 1 });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toBeNull();
  });

  it('trims and accepts normal strings', () => {
    const r = architectAdvisoryFieldSchema.safeParse('  hello  ');
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toBe('hello');
  });
});
