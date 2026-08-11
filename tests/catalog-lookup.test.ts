import { describe, expect, it } from 'vitest';

// Tests use the FULL lookup so the existing `.tier` assertions still
// resolve. The slim lookup at `@/lib/catalog/lookup` is exercised
// implicitly via `applyCategoryLockSurvivors` + `resolveToolMention`
// (whose return values only touch slim fields like `displayName`).
import { ALL_CATALOG_TOOLS } from '@/lib/catalog/data';
import {
  applyCategoryLockSurvivors,
  CATALOG_ID_LIST,
  getCatalogIdSet,
  resolveToolMention,
} from '@/lib/catalog/lookup';
import { getToolByIdFull as getToolById } from '@/lib/catalog/lookup-server';

describe('catalog lookup', () => {
  it('getToolById returns core tool', () => {
    const t = getToolById('next-js');
    expect(t?.displayName).toBe('Next.js');
    expect(t?.tier).toBe('core');
  });

  it('getToolById returns extended tool', () => {
    const t = getToolById('remix');
    expect(t?.displayName).toBe('Remix');
    expect(t?.tier).toBe('extended');
  });

  it('resolveToolMention resolves display name', () => {
    const t = resolveToolMention('Vercel');
    expect(t?.id).toBe('vercel');
  });

  it('resolveToolMention maps common alias to catalog id', () => {
    expect(resolveToolMention('nextjs')?.id).toBe('next-js');
  });

  it('resolveToolMention maps material shorthand to MUI', () => {
    expect(resolveToolMention('material')?.id).toBe('material-ui');
  });

  it('CATALOG_ID_LIST matches merged catalog size and set', () => {
    expect(CATALOG_ID_LIST.length).toBe(ALL_CATALOG_TOOLS.length);
    expect(getCatalogIdSet().size).toBe(ALL_CATALOG_TOOLS.length);
  });

  it('applyCategoryLockSurvivors picks first per category in order', () => {
    const r = applyCategoryLockSurvivors(['nextjs', 'vercel', 'supabase']);
    expect(r.canonicalStackIds).toContain('next-js');
    expect(r.canonicalStackIds).toContain('supabase');
    // vercel and nextjs are both frontend_and_hosting - second in category is skipped
    expect(r.canonicalStackIds).not.toContain('vercel');
  });
});
