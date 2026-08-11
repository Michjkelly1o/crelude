/**
 * Phase 6.14 — locks the KNOWN_CAPABILITIES contract.
 *
 * The audit § 2.3 flagged the silent-typo failure mode this registry
 * closes: `'export-n8n-json'` vs `'export_n8n_json'` would have
 * disabled the n8n badge with no warning. The Zod refinement in
 * `validateCapabilities` is the enforcement boundary; this suite is
 * its regression guard.
 *
 * Tests:
 *   1. `isKnownCapability` is a true type guard for every entry.
 *   2. `validateCapabilities` accepts an all-known array.
 *   3. `validateCapabilities` reports unknown tags individually, not
 *      as a single Zod error blob.
 *   4. `KNOWN_CAPABILITIES` is unique (no accidental duplicates).
 *   5. Specific load-bearing tags exist (export-n8n-json, schema-sql,
 *      schema-nosql, schema-custom).
 */

import { describe, expect, it } from 'vitest';

import {
  KNOWN_CAPABILITIES,
  capabilityEnum,
  isKnownCapability,
  validateCapabilities,
} from '@/lib/catalog/capabilities';

describe('catalog capabilities registry', () => {
  it('isKnownCapability returns true for every registered tag', () => {
    for (const tag of KNOWN_CAPABILITIES) {
      expect(isKnownCapability(tag)).toBe(true);
    }
  });

  it('isKnownCapability returns false for typos / unknown tags', () => {
    expect(isKnownCapability('export_n8n_json')).toBe(false); // underscore typo
    expect(isKnownCapability('schema-mongo')).toBe(false);
    expect(isKnownCapability('')).toBe(false);
    expect(isKnownCapability('not-a-tag')).toBe(false);
  });

  it('validateCapabilities accepts a null / empty list as ok', () => {
    expect(validateCapabilities(null)).toEqual({ ok: true, value: [] });
    expect(validateCapabilities(undefined)).toEqual({ ok: true, value: [] });
    expect(validateCapabilities([])).toEqual({ ok: true, value: [] });
  });

  it('validateCapabilities accepts an all-known array', () => {
    const all = ['schema-sql', 'payment-gateway', 'transactional-email'];
    const result = validateCapabilities(all);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(all);
  });

  it('validateCapabilities reports each unknown tag individually', () => {
    const mixed = ['schema-sql', 'export_n8n_json', 'transactional-email', 'mystery'];
    const result = validateCapabilities(mixed);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      // Sorted listing keeps the sync-catalog error output predictable
      // even if Set / Array iteration order shifts across runtimes.
      expect(result.unknown.sort()).toEqual(['export_n8n_json', 'mystery']);
    }
  });

  it('KNOWN_CAPABILITIES has no duplicate entries', () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const tag of KNOWN_CAPABILITIES) {
      if (seen.has(tag)) dupes.push(tag);
      seen.add(tag);
    }
    expect(dupes).toEqual([]);
  });

  it('includes the load-bearing feature-detection tags', () => {
    // These four are referenced by `n8n-capability.ts`,
    // `database-schema-capabilities.ts`, and the maintainer guide as
    // the gates for the two cached features. Lose any of them and the
    // ⚡ badge or the DB schema modal silently disappear.
    expect(KNOWN_CAPABILITIES).toContain('export-n8n-json');
    expect(KNOWN_CAPABILITIES).toContain('schema-sql');
    expect(KNOWN_CAPABILITIES).toContain('schema-nosql');
    expect(KNOWN_CAPABILITIES).toContain('schema-custom');
  });

  it('exports a Zod enum that round-trips for every known tag', () => {
    for (const tag of KNOWN_CAPABILITIES) {
      const parsed = capabilityEnum.safeParse(tag);
      expect(parsed.success).toBe(true);
    }
    expect(capabilityEnum.safeParse('export_n8n_json').success).toBe(false);
  });
});
