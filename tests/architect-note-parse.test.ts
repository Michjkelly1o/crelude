import { describe, expect, it } from 'vitest';

import {
  composeDeterministicArchitectNote,
  appendOptionalArchitectPolish,
} from '@/lib/pipeline/architect-note';
import { parseArchitectAdvisoryMarkdown } from '@/lib/pipeline/architect-note-parse';

describe('parseArchitectAdvisoryMarkdown', () => {
  it('parses the blank-canvas v2 note (no user tools)', () => {
    const md = composeDeterministicArchitectNote(['next-js', 'supabase'], ['next-js', 'supabase'], []);
    const parsed = parseArchitectAdvisoryMarkdown(md);
    expect(parsed.format).toBe('v2');
    expect(parsed.requestedStack).toBeNull();
    expect(parsed.recommendedTools).toContain('Next.js');
    expect(parsed.recommendedTools).toContain('Supabase');
    expect(parsed.rationale).toBeTruthy();
  });

  it('parses the full v2 note with system adjustments', () => {
    const md = composeDeterministicArchitectNote(
      ['next-js', 'vercel', 'supabase'],
      ['next-js', 'supabase'],
      ['DEDUPLICATED: Kept: Next.js, Supabase. Omitted: Vercel.'],
      [],
      undefined,
      ['Next.js', 'Vercel', 'Supabase'],
      true
    );
    const parsed = parseArchitectAdvisoryMarkdown(md);
    expect(parsed.format).toBe('v2');
    expect(parsed.requestedStack).toContain('Next.js');
    expect(parsed.requestedStack).toContain('Vercel');
    expect(parsed.adjustments).not.toBeNull();
    expect(parsed.adjustments?.removed).toContain('Vercel');
    expect(parsed.rationale).toBeTruthy();
  });

  it('splits rationale and polish into separate fields', () => {
    const base = composeDeterministicArchitectNote(['next-js'], ['next-js'], []);
    const withPolish = appendOptionalArchitectPolish(
      base,
      'Lean infra keeps your launch budget intact while leaving room to scale.'
    );
    const parsed = parseArchitectAdvisoryMarkdown(withPolish);
    expect(parsed.rationale).toBeTruthy();
    expect(parsed.inShort).toContain('Lean infra');
  });

  it('tolerates `*` bullets and trailing colons on section titles', () => {
    const md = [
      '## Requested stack:',
      '',
      'Stripe, Zapier, n8n',
      '',
      '## System adjustments:',
      '',
      '* **Added:** Make',
      '* **Removed:** Zapier, n8n',
      '',
      '## Architectural rationale',
      '',
      'Consolidated automation tools to a single source of truth.',
    ].join('\n');
    const parsed = parseArchitectAdvisoryMarkdown(md);
    expect(parsed.requestedStack).toContain('Stripe');
    expect(parsed.adjustments?.added).toEqual(['Make']);
    expect(parsed.adjustments?.removed).toEqual(['Zapier', 'n8n']);
    expect(parsed.rationale).toMatch(/single source of truth/i);
  });

  it('falls back to legacy format when older headings appear', () => {
    const md = [
      '## What you asked for',
      '',
      'Lots of tools.',
      '',
      '## What we recommend',
      '',
      'A leaner stack.',
    ].join('\n');
    const parsed = parseArchitectAdvisoryMarkdown(md);
    expect(parsed.format).toBe('legacy');
    expect(parsed.legacyBody).toContain('What you asked for');
  });

  it('returns null adjustments when bullets are absent (no false-positive removal)', () => {
    const md = [
      '## Requested stack',
      '',
      'Next.js, Supabase',
      '',
      '## Architectural rationale',
      '',
      'Validated.',
    ].join('\n');
    const parsed = parseArchitectAdvisoryMarkdown(md);
    expect(parsed.adjustments).toBeNull();
    expect(parsed.requestedStack).toContain('Next.js');
  });
});
