/**
 * Pulls every row from the `tools` table in Supabase and rewrites
 * `lib/catalog/data.ts`. Run with:
 *
 *     npm run sync-catalog
 *
 * Phase 6.13 — pre-write validation:
 * Before writing, every fetched row is run through `catalogToolZod` AND
 * its `capabilities` array is checked against the central
 * `KNOWN_CAPABILITIES` registry. Drift in either direction (Supabase
 * column dropped, capability tag typo) aborts the sync with a useful
 * error message instead of letting bad data ship to production.
 *
 * To add a new capability tag: edit `lib/catalog/capabilities.ts`,
 * commit, then update the Supabase row. The sync will refuse until
 * those two are in lockstep.
 */

import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as dotenv from 'dotenv';
import { z } from 'zod';

import { KNOWN_CAPABILITIES, validateCapabilities } from '../lib/catalog/capabilities';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! // Anon key is fine for reading
);

/**
 * Minimal Zod schema for a single catalog row. Mirrors
 * `lib/catalog/types.ts` CatalogTool — kept independent so a column
 * rename in the runtime type doesn't silently invalidate the sync
 * (the failure mode this is meant to catch).
 *
 * Loose by design: optional fields stay optional, unknown extra columns
 * are ignored (Supabase sometimes carries timestamps we don't care
 * about). Strict on the load-bearing fields.
 */
const catalogToolZod = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  category: z.string().min(1),
  website: z.string().min(1),
  documentation: z.string().min(1),
  capabilities: z.array(z.string()).nullable(),
  ruleProfiles: z.array(z.string()).nullable(),
  tier: z.enum(['core', 'extended']),
  tierBadge: z.string().nullable().optional(),
  pricing: z.string(),
  pricingUrl: z.string().nullable().optional(),
  estimatedCost: z.object({
    min: z.number(),
    middle: z.number(),
    max: z.number(),
  }),
  purpose: z.string(),
  bestFor: z.string(),
  tags: z.array(z.string()),
  aliases: z.array(z.string()).optional(),
}).passthrough();

async function syncTools(): Promise<void> {
  console.log('Fetching tools from Supabase Table Editor...');

  const { data: tools, error } = await supabase
    .from('tools')
    .select('*')
    .order('displayName', { ascending: true });

  if (error) {
    console.error('Failed to fetch tools:', error);
    process.exit(1);
  }
  if (!Array.isArray(tools) || tools.length === 0) {
    console.error('Supabase returned no tools — refusing to overwrite data.ts with an empty array.');
    process.exit(1);
  }

  // ── Pre-write validation ───────────────────────────────────────────
  // (1) Per-row Zod check; (2) capability-registry check. Both errors
  // are surfaced together at the end, so a maintainer fixing one issue
  // doesn't have to re-run to discover the next.
  const zodErrors: string[] = [];
  const capabilityErrors: { id: string; unknown: string[] }[] = [];

  for (const row of tools) {
    const zod = catalogToolZod.safeParse(row);
    if (!zod.success) {
      const summary = zod.error.issues
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      zodErrors.push(`${(row as { id?: string }).id ?? '<missing-id>'}: ${summary}`);
      continue;
    }
    const caps = validateCapabilities(zod.data.capabilities);
    if (!caps.ok) {
      capabilityErrors.push({ id: zod.data.id, unknown: caps.unknown });
    }
  }

  if (zodErrors.length > 0 || capabilityErrors.length > 0) {
    console.error('\nSync aborted — Supabase data does not match expected shape:\n');
    if (zodErrors.length > 0) {
      console.error('Zod validation failures:');
      for (const e of zodErrors) console.error(`  • ${e}`);
      console.error('');
    }
    if (capabilityErrors.length > 0) {
      console.error('Unknown capability tags (not in lib/catalog/capabilities.ts):');
      for (const e of capabilityErrors) {
        console.error(`  • ${e.id}: ${e.unknown.join(', ')}`);
      }
      console.error('');
      console.error(`Allowed tags: ${KNOWN_CAPABILITIES.length} total. Add new ones in lib/catalog/capabilities.ts FIRST, then retry.\n`);
    }
    process.exit(1);
  }

  // ── Write data.ts ──────────────────────────────────────────────────
  const fileContent = `// AUTO-GENERATED FROM SUPABASE TABLE EDITOR
import type { CatalogTool } from './types';

export const ALL_CATALOG_TOOLS: CatalogTool[] = ${JSON.stringify(tools, null, 2)};
`;

  fs.writeFileSync('./lib/catalog/data.ts', fileContent);
  console.log(`Successfully synced ${tools.length} tools to data.ts! (validated ${tools.length} rows + ${KNOWN_CAPABILITIES.length} known capability tags)`);
}

syncTools();
