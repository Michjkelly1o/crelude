/**
 * Regression for Round-2 audit § 2.7 — code-side alias supplements.
 *
 * `EXTRA_TOOL_ALIASES` lives in code (not in the Supabase-synced
 * `data.ts`) so maintainers can add common shorthand without coordinating
 * with the catalog sync. The lookup layer folds these into the same
 * alias map the per-row aliases populate.
 *
 * If this file drifts, the most-typed user shortcuts ("ChatGPT", "v0",
 * "supa") fall through to `dropped_user_tools` and the narrative linter
 * strips them — exactly the regression the audit § 2.7 closed.
 */
import { describe, expect, it } from 'vitest';

import { resolveToolMention } from '@/lib/catalog/lookup';
import { EXTRA_TOOL_ALIASES, iterateExtraAliases } from '@/lib/catalog/extra-aliases';
import { ALL_CATALOG_TOOLS_CLIENT } from '@/lib/catalog/catalog-client';

describe('EXTRA_TOOL_ALIASES (audit § 2.7)', () => {
  it('resolves the audit-cited LLM-shortcut prompts to OpenAI API', () => {
    expect(resolveToolMention('ChatGPT')?.id).toBe('openai-api');
    expect(resolveToolMention('chatgpt')?.id).toBe('openai-api');
    expect(resolveToolMention('GPT-4')?.id).toBe('openai-api');
    expect(resolveToolMention('GPT-4o')?.id).toBe('openai-api');
    expect(resolveToolMention('GPT-5')?.id).toBe('openai-api');
    expect(resolveToolMention('OpenAI')?.id).toBe('openai-api');
  });

  it('resolves Anthropic shorthand', () => {
    expect(resolveToolMention('Anthropic')?.id).toBe('anthropic-claude-api');
    expect(resolveToolMention('Claude')?.id).toBe('anthropic-claude-api');
    expect(resolveToolMention('Claude Sonnet')?.id).toBe('anthropic-claude-api');
  });

  it('resolves Google Gemini shorthand', () => {
    expect(resolveToolMention('Gemini')?.id).toBe('google-gemini-api');
    expect(resolveToolMention('Google Gemini')?.id).toBe('google-gemini-api');
  });

  it('resolves Next.js shorthand variations', () => {
    expect(resolveToolMention('Next')?.id).toBe('next-js');
    expect(resolveToolMention('nextjs')?.id).toBe('next-js');
    expect(resolveToolMention('Next.js')?.id).toBe('next-js');
  });

  it('resolves shadcn shorthand to shadcn-ui', () => {
    expect(resolveToolMention('shadcn')?.id).toBe('shadcn-ui');
    expect(resolveToolMention('shadcnui')?.id).toBe('shadcn-ui');
  });

  it('resolves Supabase shorthand', () => {
    expect(resolveToolMention('supa')?.id).toBe('supabase');
  });

  it('resolves Lemon Squeezy shorthand', () => {
    expect(resolveToolMention('Lemon')?.id).toBe('lemon-squeezy');
    expect(resolveToolMention('LemonSqueezy')?.id).toBe('lemon-squeezy');
  });

  it('resolves Auth.js / NextAuth variants', () => {
    expect(resolveToolMention('NextAuth')?.id).toBe('auth-js');
    expect(resolveToolMention('next-auth')?.id).toBe('auth-js');
    expect(resolveToolMention('authjs')?.id).toBe('auth-js');
  });

  it('every EXTRA_TOOL_ALIASES key is a real catalog id (no silent drops in prod)', () => {
    const ids = new Set(ALL_CATALOG_TOOLS_CLIENT.map((t) => t.id));
    const orphans = Object.keys(EXTRA_TOOL_ALIASES).filter((id) => !ids.has(id));
    expect(orphans).toEqual([]);
  });

  it('every individual alias is non-empty and trimmed', () => {
    for (const { toolId, alias } of iterateExtraAliases()) {
      expect(alias.trim()).toBe(alias);
      expect(alias.length).toBeGreaterThan(0);
      expect(toolId.trim()).toBe(toolId);
    }
  });

  it('no duplicate aliases across DIFFERENT tools (would be ambiguous lookups)', () => {
    const seen = new Map<string, string>();
    const collisions: Array<{ alias: string; toolA: string; toolB: string }> = [];
    for (const { toolId, alias } of iterateExtraAliases()) {
      const key = alias.toLowerCase().trim();
      const prior = seen.get(key);
      if (prior !== undefined && prior !== toolId) {
        collisions.push({ alias, toolA: prior, toolB: toolId });
      } else {
        seen.set(key, toolId);
      }
    }
    expect(collisions).toEqual([]);
  });
});
