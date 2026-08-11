/**
 * Generates `lib/catalog/catalog-client.ts` from `lib/catalog/data.ts`.
 *
 * What this does
 * --------------
 * Reads the full catalog (server-only) and emits a slim, client-safe
 * mirror that contains only the 8 fields the browser actually reads:
 *
 *     id, displayName, category, website,
 *     pricing, pricingUrl, capabilities, aliases
 *
 * The server-only fields (`purpose`, `bestFor`, `tags`, `ruleProfiles`,
 * `tier`, `tierBadge`, `documentation`, `estimatedCost`) stay confined
 * to `data.ts`. See `lib/catalog/types.ts` for the type split.
 *
 * Why this exists
 * ---------------
 * Without the split, every client visitor downloads the full 350 KB
 * catalog source (211 KB minified) so it can render five fields per
 * tool. The mirror is roughly 60% smaller; at scale (1000+ tools) the
 * savings compound proportionally.
 *
 * Why we PARSE data.ts as text instead of importing it
 * ----------------------------------------------------
 * `lib/catalog/data.ts` carries `import 'server-only'` which throws at
 * module load outside a Server Component. The generator runs in plain
 * Node, so an `import` would trip that guard. We use the existing
 * "auto-generated" property: the file body is a JSON-style array
 * literal we can slice out and `JSON.parse` directly. No execution
 * required — works regardless of future runtime guards.
 *
 * When to run
 * -----------
 * Automatically: `predev` + `prebuild` npm hooks wire this in.
 * Manually:     `npm run sync:catalog-client`
 *
 * The script is idempotent — re-running it on an unchanged `data.ts`
 * produces a byte-identical `catalog-client.ts`. A CI check
 * (`npm run check:catalog-client-drift`) confirms the committed file
 * is fresh.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CatalogTool } from '../lib/catalog/types';

const REPO_ROOT = resolve(__dirname, '..');
const DATA_PATH = resolve(REPO_ROOT, 'lib/catalog/data.ts');
const OUTPUT_PATH = resolve(REPO_ROOT, 'lib/catalog/catalog-client.ts');

/**
 * The 8 fields that survive the slim. Anything else is dropped.
 *
 * Stays an array (not a Set) so the emitted JSON preserves the
 * authoring order from `data.ts` — easier to grep, easier to diff.
 */
const KEEP_FIELDS = [
  'id',
  'displayName',
  'category',
  'website',
  'pricing',
  'pricingUrl',
  'capabilities',
  'aliases',
] as const;

/**
 * Parse the catalog source by extracting the array body between
 * `= [` and the matching `];` at end-of-file. `data.ts` is hand-edited
 * via Supabase sync; the format has stayed stable across migrations.
 *
 * Throws a loud error if the format ever drifts so the failure isn't
 * silent.
 */
function readFullCatalog(): unknown[] {
  const src = readFileSync(DATA_PATH, 'utf-8');
  const openIdx = src.indexOf('= [');
  if (openIdx === -1) {
    throw new Error(
      `[catalog-client] Could not locate "= [" in ${DATA_PATH}. ` +
        `Either the file format changed or data.ts is missing its array literal.`,
    );
  }
  // Find the closing `];` — scan from the end so we ignore any earlier
  // `];` that might appear inside a string (unlikely but defensive).
  const closeIdx = src.lastIndexOf('];');
  if (closeIdx === -1 || closeIdx < openIdx) {
    throw new Error(
      `[catalog-client] Could not locate trailing "];" in ${DATA_PATH}.`,
    );
  }
  const body = src.slice(openIdx + 2, closeIdx + 1); // `[ ... ]`
  try {
    return JSON.parse(body);
  } catch (err) {
    throw new Error(
      `[catalog-client] data.ts body is not valid JSON: ${err instanceof Error ? err.message : String(err)}.\n` +
        `Edits to data.ts must keep the array as JSON-literal (quoted property names, no comments).`,
    );
  }
}

function toSlim(full: Record<string, unknown>): CatalogTool {
  const slim: Record<string, unknown> = {};
  for (const field of KEEP_FIELDS) {
    const value = full[field];
    if (value == null) continue;
    // Drop empty aliases arrays to keep the file small + diffs clean.
    if (field === 'aliases' && Array.isArray(value) && value.length === 0) {
      continue;
    }
    slim[field] = value;
  }
  return slim as unknown as CatalogTool;
}

const fullTools = readFullCatalog();
const slimTools = fullTools.map((t) => toSlim(t as Record<string, unknown>));

const body = JSON.stringify(slimTools, null, 2);

const output = `// AUTO-GENERATED FROM lib/catalog/data.ts — DO NOT EDIT BY HAND.
//
// Regenerate with: npm run sync:catalog-client
// (runs automatically before \`npm run dev\` and \`npm run build\`).
//
// This file is the CLIENT-SAFE mirror of the catalog. The full data
// (purpose, bestFor, tags, ruleProfiles, tier, tierBadge,
// documentation, estimatedCost) lives in \`lib/catalog/data.ts\`
// which is \`import 'server-only'\` and rejects client imports.

import type { CatalogTool } from './types';

export const ALL_CATALOG_TOOLS_CLIENT: CatalogTool[] = ${body};
`;

// Skip the write when nothing changed so file mtime stays stable for
// incremental build caches.
let previous = '';
try {
  previous = readFileSync(OUTPUT_PATH, 'utf-8');
} catch {
  // first run — fine
}

if (previous === output) {
  console.log(`[catalog-client] no changes (${slimTools.length} tools)`);
} else {
  writeFileSync(OUTPUT_PATH, output, 'utf-8');
  console.log(
    `[catalog-client] wrote ${OUTPUT_PATH} (${slimTools.length} tools, ${Math.round(output.length / 1024)} KB)`,
  );
}
