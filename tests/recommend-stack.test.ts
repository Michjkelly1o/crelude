import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the LLM layer so we test the guardrails (catalog validation, dedupe,
// error handling) without a network call. Only `generateStructured` is used
// by recommend-stack; the catalog validation (`getToolByIdFull`) stays REAL.
const mockGenerate = vi.fn();
vi.mock('@/lib/ai', () => ({
  generateStructured: (...args: unknown[]) => mockGenerate(...args),
}));

import { recommendCatalogStack } from '@/lib/pipeline/recommend-stack';

const call = () =>
  recommendCatalogStack({ inputText: 'an app', comfortLevel: 'visual', primaryGoal: 'personal' });

describe('recommendCatalogStack guardrails', () => {
  beforeEach(() => mockGenerate.mockReset());

  it('keeps only real catalog ids and drops hallucinated ones', async () => {
    mockGenerate.mockResolvedValue({
      parsed: { tool_ids: ['supabase', 'clerk', 'totally-fake-vendor-xyz', 'next-js'] },
    });
    const ids = await call();
    expect(ids).toContain('supabase');
    expect(ids).toContain('clerk');
    expect(ids).toContain('next-js');
    expect(ids).not.toContain('totally-fake-vendor-xyz');
  });

  it('dedupes repeated ids', async () => {
    mockGenerate.mockResolvedValue({ parsed: { tool_ids: ['supabase', 'supabase', 'clerk'] } });
    const ids = await call();
    expect(ids.filter((i) => i === 'supabase')).toHaveLength(1);
  });

  it('returns [] when the response is unusable (caller falls back to the baseline)', async () => {
    // `parsed: null` makes the `.tool_ids` read throw inside the function —
    // exercises the catch/fallback the same way an upstream 502 or a JSON
    // parse failure would, without relying on mock-throw semantics.
    mockGenerate.mockResolvedValue({ parsed: null });
    expect(await call()).toEqual([]);
  });

  it('returns [] on a malformed response shape', async () => {
    mockGenerate.mockResolvedValue({ parsed: { not_tool_ids: 123 } });
    expect(await call()).toEqual([]);
  });

  it('caps the number of tools it returns', async () => {
    // 12 valid ids in → capped at the module's MAX_RECOMMENDED (9).
    const many = [
      'next-js', 'supabase', 'clerk', 'stripe', 'resend', 'n8n',
      'browserbase', 'openai-api', 'hygraph', 'vercel', 'twilio', 'crawlee',
    ];
    mockGenerate.mockResolvedValue({ parsed: { tool_ids: many } });
    const ids = await call();
    expect(ids.length).toBeLessThanOrEqual(9);
  });
});
