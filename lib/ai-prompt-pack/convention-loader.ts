/**
 * Convention-lock loader for the AI Prompts feature.
 *
 * Reads `*.md` files from `lib/ai-prompt-pack/conventions/` synchronously
 * at module init, parses each file's YAML frontmatter + markdown body,
 * caches the result in memory.
 *
 * Why hand-rolled YAML parsing (no gray-matter / js-yaml dependency):
 *   - The frontmatter we use is tiny + fully under our control: `id`,
 *     `display_name`, `stack` (array), `authored_at`, `last_reviewed_at`.
 *   - Adding a transitive dep for ~10 lines of parsing is not worth it.
 *   - Tests (Phase 3) lock the expected shape so drift is caught early.
 *
 * Why throw at module init (not at request time):
 *   - A broken lock file silently degrades AI prompt output for some
 *     blueprints. Loud failure at boot is the right loss surface.
 *
 * See [docs/Feature-Specification-AI-Prompts.md](../../docs/Feature-Specification-AI-Prompts.md)
 * § 4-5 for the full design.
 */
import 'server-only';

import fs from 'node:fs';
import path from 'node:path';

export type ConventionLock = {
  /** Stable identifier (from frontmatter `id`), used for telemetry. */
  id: string;
  /** Human-readable label (frontmatter `display_name`). */
  displayName: string;
  /** Catalog tool ids — every one must be in the user's canonical_stack for the lock to apply. */
  stack: string[];
  /** Raw markdown body (everything after the closing `---` of the frontmatter). */
  body: string;
  /** ISO date (frontmatter `authored_at`). */
  authoredAt: string;
  /** ISO date (frontmatter `last_reviewed_at`). */
  lastReviewedAt: string;
  /** Filename without extension — for error messages + telemetry. */
  filename: string;
};

const CONVENTIONS_DIR = path.join(
  process.cwd(),
  'lib',
  'ai-prompt-pack',
  'conventions',
);

const cached: ConventionLock[] = loadAllLocks();

/** All loaded locks. Order is not guaranteed; matcher sorts by stack length. */
export function getAllLocks(): readonly ConventionLock[] {
  return cached;
}

/**
 * Find the convention lock that best matches the user's stack.
 *
 * Algorithm (spec § 4.5):
 *   1. Stack-subset match — lock applies when EVERY id in `lock.stack`
 *      is in the user's canonical_stack.
 *   2. Tie-break by largest matching stack (more idioms pinned = win).
 *   3. Returns null when no lock matches → context-only fallback.
 */
export function matchLock(
  canonicalStack: readonly string[],
): ConventionLock | null {
  if (canonicalStack.length === 0) return null;
  const stackSet = new Set(canonicalStack);
  const matched = cached.filter((lock) =>
    lock.stack.every((id) => stackSet.has(id)),
  );
  if (matched.length === 0) return null;
  matched.sort((a, b) => b.stack.length - a.stack.length);
  return matched[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// Loader (runs once at module init)
// ─────────────────────────────────────────────────────────────────────────────

function loadAllLocks(): ConventionLock[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(CONVENTIONS_DIR, { withFileTypes: true });
  } catch (err) {
    // No conventions directory at all — this is OK, the feature just
    // operates in context-only mode for every stack.
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const out: ConventionLock[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.endsWith('.md')) continue;
    const fullPath = path.join(CONVENTIONS_DIR, entry.name);
    const raw = fs.readFileSync(fullPath, 'utf8');
    const filename = entry.name.replace(/\.md$/, '');
    try {
      out.push(parseLockFile(raw, filename));
    } catch (err) {
      // Loud failure: a broken lock file would silently degrade output.
      throw new Error(
        `[ai-prompt-pack] Failed to load convention lock "${entry.name}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Minimal YAML-frontmatter parser
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse a lock file's raw text into a typed `ConventionLock`.
 *
 * Expected shape:
 *   ---
 *   id: next-supabase-clerk-stripe-resend
 *   display_name: Next.js + Supabase + Clerk + Stripe + Resend
 *   stack: [next-js, supabase, clerk, stripe, resend]
 *   authored_at: 2026-06-11
 *   last_reviewed_at: 2026-06-11
 *   ---
 *   {markdown body...}
 *
 * Exported for unit testing; production code reaches it only via
 * `loadAllLocks()` at module init.
 */
export function parseLockFile(raw: string, filename: string): ConventionLock {
  if (!raw.startsWith('---')) {
    throw new Error('Missing frontmatter — file must begin with `---`.');
  }
  // Find the closing `---` (line starting with `---` after the opening one).
  const lines = raw.split('\n');
  let closeIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trimEnd() === '---') {
      closeIdx = i;
      break;
    }
  }
  if (closeIdx === -1) {
    throw new Error('Frontmatter is not closed — expected a second `---` line.');
  }

  const frontmatterLines = lines.slice(1, closeIdx);
  const bodyLines = lines.slice(closeIdx + 1);

  const fm = parseFrontmatter(frontmatterLines);

  // Required-field checks
  const id = expectString(fm, 'id');
  const displayName = expectString(fm, 'display_name');
  const stack = expectStringArray(fm, 'stack');
  const authoredAt = expectString(fm, 'authored_at');
  const lastReviewedAt = expectString(fm, 'last_reviewed_at');

  if (stack.length === 0) {
    throw new Error('`stack` must contain at least one catalog tool id.');
  }

  // Body: strip leading blank lines but otherwise verbatim.
  let body = bodyLines.join('\n');
  body = body.replace(/^\s*\n+/, '');
  if (body.trim().length === 0) {
    throw new Error('Body is empty — a convention lock must have a markdown body.');
  }

  return { id, displayName, stack, body, authoredAt, lastReviewedAt, filename };
}

type FrontmatterMap = Map<string, string | string[]>;

function parseFrontmatter(lines: readonly string[]): FrontmatterMap {
  const out: FrontmatterMap = new Map();
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trim().length === 0) continue;
    if (line.trim().startsWith('#')) continue; // YAML comment
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      throw new Error(`Malformed frontmatter line (missing colon): "${line}"`);
    }
    const key = line.slice(0, colonIdx).trim();
    const rawValue = line.slice(colonIdx + 1).trim();
    if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
      // Inline array: [a, b, c]
      const inner = rawValue.slice(1, -1).trim();
      const items = inner.length === 0
        ? []
        : inner.split(',').map((s) => stripQuotes(s.trim())).filter((s) => s.length > 0);
      out.set(key, items);
    } else {
      out.set(key, stripQuotes(rawValue));
    }
  }
  return out;
}

function stripQuotes(s: string): string {
  if (s.length < 2) return s;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function expectString(fm: FrontmatterMap, key: string): string {
  const v = fm.get(key);
  if (v == null) throw new Error(`Frontmatter missing required field "${key}".`);
  if (Array.isArray(v)) {
    throw new Error(`Frontmatter field "${key}" must be a string, got an array.`);
  }
  if (v.length === 0) {
    throw new Error(`Frontmatter field "${key}" must not be empty.`);
  }
  return v;
}

function expectStringArray(fm: FrontmatterMap, key: string): string[] {
  const v = fm.get(key);
  if (v == null) throw new Error(`Frontmatter missing required field "${key}".`);
  if (!Array.isArray(v)) {
    throw new Error(`Frontmatter field "${key}" must be an array (e.g. \`[a, b, c]\`).`);
  }
  return v;
}
