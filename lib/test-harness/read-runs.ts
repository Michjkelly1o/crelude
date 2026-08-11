/**
 * Test Harness — reader side
 *
 * Reads recent run records from `.test-runs/*.jsonl` for the
 * test-harness page. Server-only (Node fs); the page imports this in
 * a Server Component so the filesystem stays on the server.
 *
 * Capture writes one line per call across daily files; this reader
 * fans out across the most recent N days' worth of files and returns
 * the most recent `limit` records sorted by timestamp descending.
 * That's enough for the "what did I just run?" table without needing
 * an index or full sort across history.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { HarnessRecord } from './capture';

const STORAGE_DIR = path.resolve(process.cwd(), '.test-runs');

/**
 * Default look-back window. 14 days × ~50 runs/day comfortably hits
 * the table's "last 100" view without scanning ancient files.
 */
const LOOKBACK_DAYS = 14;

/**
 * Read up to `limit` most recent harness records, newest first.
 * Returns `[]` when the directory doesn't exist, when no recent files
 * are present, or in production (the page that consumes this also
 * guards on NODE_ENV — defense in depth, plus correct behavior if
 * someone wires it up elsewhere).
 */
export async function readRecentRuns(limit = 100): Promise<HarnessRecord[]> {
  if (process.env.NODE_ENV !== 'development') return [];

  let dirEntries: string[];
  try {
    dirEntries = await fs.readdir(STORAGE_DIR);
  } catch {
    // Missing directory is the common case before the first run.
    return [];
  }

  // Daily files are named YYYY-MM-DD.jsonl — string-sort puts the
  // newest at the end without parsing dates.
  const dailyFiles = dirEntries
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
    .sort()
    .reverse()
    .slice(0, LOOKBACK_DAYS);

  const records: HarnessRecord[] = [];

  for (const file of dailyFiles) {
    if (records.length >= limit * 2) break; // gather extra for sort headroom

    let contents: string;
    try {
      contents = await fs.readFile(path.join(STORAGE_DIR, file), 'utf8');
    } catch {
      continue;
    }

    const lines = contents.split('\n').filter((l) => l.length > 0);
    for (const line of lines) {
      try {
        // No schema validation — these files are owned by `capture.ts`
        // and we trust their shape. A corrupt line gets skipped, not
        // crashed-on, because partial writes during a kill are
        // realistic.
        const parsed = JSON.parse(line) as HarnessRecord;
        if (
          parsed &&
          typeof parsed === 'object' &&
          typeof parsed.timestamp === 'string'
        ) {
          records.push(parsed);
        }
      } catch {
        // Skip corrupt line, keep going.
      }
    }
  }

  // Newest first. ISO strings sort lexicographically by date.
  records.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return records.slice(0, limit);
}
