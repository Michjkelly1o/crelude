import { describe, expect, it } from 'vitest';

import { openAiCanonicalStackEntryItemSchema } from '@/lib/schemas/project-plan-openai';
import { canonicalStackArraySchema, catalogStackIdSchema } from '@/lib/schemas/project-plan';

describe('project-plan Zod', () => {
  it('rejects unknown catalog id', () => {
    const r = catalogStackIdSchema.safeParse('definitely_not_in_catalog_zzz');
    expect(r.success).toBe(false);
  });

  it('accepts id + custom object union', () => {
    const r = canonicalStackArraySchema.safeParse([
      'next-js',
      {
        is_custom: true,
        name: 'ACME',
        category: 'cms_and_content',
        website: 'https://example.com',
        reason: 'Niche headless',
      },
    ]);
    expect(r.success).toBe(true);
  });
});

describe('OpenAI JSON schema (Step A stack items)', () => {
  it('uses anyOf, not oneOf, for OpenAI strict structured outputs', () => {
    expect('anyOf' in openAiCanonicalStackEntryItemSchema).toBe(true);
    expect('oneOf' in openAiCanonicalStackEntryItemSchema).toBe(false);
  });
});
