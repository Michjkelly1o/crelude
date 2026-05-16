import { describe, expect, it } from 'vitest';

import {
  appendOptionalArchitectPolish,
  buildStackDeltaLedger,
  composeDeterministicArchitectNote,
} from '@/lib/pipeline/architect-note';

describe('composeDeterministicArchitectNote', () => {
  it('always returns markdown (blank-canvas style when no user tool labels passed)', () => {
    const stack = ['next-js', 'supabase'] as const;
    const md = composeDeterministicArchitectNote([...stack], [...stack], []);
    expect(md).not.toBeNull();
    expect(md).toContain('## Recommended tools');
    expect(md).toContain('## Architectural rationale');
    expect(md).toMatch(/Highly optimized|production-ready stack/i);
  });

  it('returns structured sections when a tool is removed by rules', () => {
    const original = ['next-js', 'vercel', 'supabase'] as const;
    const final = ['next-js', 'supabase'] as const;
    const flags = [
      'DEDUPLICATED: Kept: Next.js, Supabase. Omitted: Vercel.',
    ];
    const md = composeDeterministicArchitectNote(
      [...original],
      [...final],
      flags,
      [],
      undefined,
      ['Next.js', 'Vercel', 'Supabase'],
      true
    );
    expect(md).not.toBeNull();
    expect(md).toContain('## Requested stack');
    expect(md).toContain('## System adjustments');
    expect(md).toContain('**Removed:**');
    expect(md).toContain('## Architectural rationale');
    expect(md).toMatch(/[Rr]edundant|single source of truth/i);
  });

  it('lists added tools from rule output', () => {
    const original = ['mux'] as const;
    const final = ['mux', 'cloudflare-r2'] as const;
    const flags = ['MISSING_INFRASTRUCTURE: Added Cloudflare R2 for media processing.'];
    const md = composeDeterministicArchitectNote(
      [...original],
      [...final],
      flags,
      [],
      undefined,
      ['Mux'],
      true
    );
    expect(md).toContain('**Added:**');
    expect(md).toMatch(/Cloudflare R2/i);
  });

  it('uses rule events for deterministic rationale axes (with user-requested tools)', () => {
    const original = ['mux'] as const;
    const final = ['mux', 'cloudflare-r2'] as const;
    const events = [
      {
        type: 'infra_added' as const,
        trigger: 'media_needs_object_storage',
        beforeTools: ['mux'],
        afterTools: ['mux', 'cloudflare-r2'],
        addedTools: ['cloudflare-r2'],
        removedTools: [] as string[],
        reasonCode: 'media_object_storage',
        reasonHuman: 'Added Cloudflare R2 for object storage.',
        alternativesConsidered: ['supabase', 'uploadthing'],
      },
    ];
    const md = composeDeterministicArchitectNote(
      [...original],
      [...final],
      [],
      [],
      events,
      ['Mux'],
      true
    );
    expect(md).not.toBeNull();
    expect(md).toContain('## Architectural rationale');
    expect(md).toMatch(/[Ff]oundational architecture layers were injected/i);
  });
});

describe('buildStackDeltaLedger', () => {
  it('tracks custom tool keys', () => {
    const original = [
      {
        is_custom: true as const,
        name: 'ACME',
        category: 'cms_and_content' as const,
        website: 'https://example.com',
        reason: 'x',
      },
    ];
    const final = [
      {
        is_custom: true as const,
        name: 'ACME',
        category: 'cms_and_content' as const,
        website: 'https://example.com',
        reason: 'x',
      },
      'stripe',
    ];
    const ledger = buildStackDeltaLedger(original, final, []);
    expect(ledger.addedLabels.some((l) => /stripe/i.test(l))).toBe(true);
    expect(ledger.removedLabels.length).toBe(0);
  });
});

describe('appendOptionalArchitectPolish', () => {
  it('appends short polish when safe', () => {
    const base = '## Architectural rationale\n\nValidated.';
    const out = appendOptionalArchitectPolish(base, 'This keeps your MVP lean and easy to operate.');
    expect(out).toContain('### In short');
    expect(out).toContain('MVP lean');
  });

  it('rejects polish that duplicates deterministic opener', () => {
    const base = '## X';
    const out = appendOptionalArchitectPolish(
      base,
      'We refined your requested stack to prevent redundancy: foo'
    );
    expect(out).toBe(base);
  });
});
