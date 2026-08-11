/**
 * The AI Safety Contract for n8n scaffolds (spec § 7.7).
 *
 * Every rule in this module closes a specific way the LLM could break the
 * user experience. They run SERVER-SIDE, in this order, on every parsed
 * workflow before it's cached:
 *
 *   1. Node-count cap         (truncate > 10)
 *   2. Layout override        (every position rewritten to [i*200, 0])
 *   3. Notes sanitization     (strip HTML + cap length)
 *   4. Orphan connection strip (target/source must exist)
 *   5. Credential leak scan   (return 502 if a real-looking key appears)
 *
 * The route handler ALSO re-validates the result against
 * `parsedN8nWorkflowSchema` after these passes — defense in depth.
 *
 * Why these rules and not others:
 *   - We never trust the LLM for layout (spec § 6 "Pile of Nodes" risk).
 *   - We never trust the LLM to stay within the node cap (LLMs ignore caps
 *     under prompt pressure).
 *   - Sanitization stops malicious / accidental HTML in notes from rendering
 *     in the modal markdown viewer.
 *   - Orphan strip stops the AI from generating connections to nodes it
 *     forgot to include (a real failure mode of older mini models).
 *   - Credential scan catches the case where the AI accidentally inserts a
 *     real-looking secret pattern into a parameters blob.
 */

import type { ParsedN8nWorkflow } from '@/lib/n8n-scaffold/schemas';

/** Hard cap on nodes per scaffold — matches the system prompt and spec § 3.A. */
export const MAX_NODES_PER_SCAFFOLD = 10;

/** Horizontal spacing per node when we override layout — matches spec § 4 rule 6. */
const LAYOUT_X_STEP = 200;

/** Cap on notes length AFTER HTML strip. Longer notes get truncated with an ellipsis. */
const MAX_NOTES_LENGTH = 500;

/**
 * Patterns that look like REAL credentials. Tuned to be conservative — we
 * want zero false positives on common placeholder strings the AI might emit
 * ("YOUR_API_KEY_HERE", "{{ $credentials.x.apiKey }}", etc.) so we only
 * match patterns with enough random-looking entropy to be plausibly real.
 *
 * If a match fires, the route returns 502 + Sentry alert; the cache is NOT
 * written. Better to make the user retry than to lock in a leaked key.
 */
const CREDENTIAL_PATTERNS: ReadonlyArray<RegExp> = [
  // OpenAI-style: sk- + 40+ random alphanumerics (real keys are ~48-56 chars)
  /sk-[A-Za-z0-9]{40,}/,
  // Stripe live/test: pk_live_, sk_live_, pk_test_, sk_test_ + 20+ random chars
  /(?:pk|sk)_(?:live|test)_[A-Za-z0-9]{20,}/,
  // AWS access key id (strict: AKIA + exactly 16 uppercase alphanumerics)
  /AKIA[0-9A-Z]{16}/,
  // GitHub fine-grained PAT / classic PAT
  /gh[pousr]_[A-Za-z0-9]{36,}/,
  // JWT (3 base64-ish segments separated by dots; first segment starts with eyJ)
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
];

// ─────────────────────────────────────────────────────────────────────────────
// HTML / notes sanitization
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Strip HTML tags + script/style content. NOT a full XSS-proof sanitizer —
 * it's a defense in depth for a field that's rendered as plain text in the
 * code viewer's notes column. The CodeViewer renders as text, not HTML, so
 * this is mostly belt-and-suspenders.
 *
 * Also collapses runs of whitespace so the AI's overly-formatted notes
 * don't blow up the modal vertically.
 */
function sanitizeNoteString(raw: string): string {
  if (typeof raw !== 'string') return '';
  const stripped = raw
    // Drop script + style blocks entirely (including their contents).
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    // Drop remaining tags.
    .replace(/<[^>]*>/g, '')
    // Collapse whitespace.
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped.length <= MAX_NOTES_LENGTH) return stripped;
  // Hard truncate + ellipsis. We don't word-break here — beginner notes are
  // usually short sentences; if we hit the cap something's already wrong.
  return `${stripped.slice(0, MAX_NOTES_LENGTH - 1)}…`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public: full normalize-and-sanitize pipeline
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Runs rules 1-4 of the safety contract. Returns a new workflow object —
 * does NOT mutate the input. Stable + deterministic: same input → same
 * output, useful for testing and for the version preview disable rule.
 *
 * The caller is expected to:
 *   1. Re-validate the result via `parsedN8nWorkflowSchema` (defense in depth)
 *   2. Run `detectCredentialLeak` on the result and 502 if any pattern fires
 *   3. ONLY then write to the L2 cache
 */
export function normalizeAndSanitizeN8nWorkflow(
  raw: ParsedN8nWorkflow,
): ParsedN8nWorkflow {
  // ── Rule 1: Node-count cap ────────────────────────────────────────────────
  // We TRUNCATE rather than reject so a near-miss (11 nodes) still ships
  // useful output. The system prompt says "max 10" so this should be rare.
  const cappedNodes = raw.nodes.slice(0, MAX_NODES_PER_SCAFFOLD);
  const survivingNames = new Set(cappedNodes.map((n) => n.name));

  // ── Rule 2: Layout override ───────────────────────────────────────────────
  // Sequential left-to-right at y=0. Server-controlled means the "pile of
  // nodes at [0,0]" bug from spec § 6 is structurally impossible.
  // ── Rule 3: Notes sanitization ────────────────────────────────────────────
  const normalizedNodes = cappedNodes.map((n, i) => ({
    ...n,
    position: [i * LAYOUT_X_STEP, 0] as [number, number],
    notes: n.notes !== undefined ? sanitizeNoteString(n.notes) : undefined,
  }));

  // ── Rule 4: Orphan connection strip ───────────────────────────────────────
  // n8n's `connections` keys/targets reference node NAMES (not ids). After
  // truncation, some source/target names may no longer exist. We drop those
  // entries entirely — keeping them would crash n8n's import.
  const prunedConnections: ParsedN8nWorkflow['connections'] = {};
  for (const [sourceName, conn] of Object.entries(raw.connections)) {
    if (!survivingNames.has(sourceName)) continue; // source dropped
    const cleanedMain = conn.main.map((portTargets) =>
      portTargets.filter((t) => survivingNames.has(t.node)),
    );
    // Don't include connection entries that became empty after filtering —
    // they'd render as confusing empty arrays in the UI.
    const hasAnyTarget = cleanedMain.some((arr) => arr.length > 0);
    if (hasAnyTarget) {
      prunedConnections[sourceName] = { main: cleanedMain };
    }
  }

  return { nodes: normalizedNodes, connections: prunedConnections };
}

// ─────────────────────────────────────────────────────────────────────────────
// Public: credential leak detection
// ─────────────────────────────────────────────────────────────────────────────

export interface CredentialLeakHit {
  /** Which node held the leak — for the Sentry alert. */
  nodeName: string;
  /** Pattern label (e.g. `"sk-OpenAI"`, `"JWT"`) — for the Sentry alert. */
  pattern: string;
}

/**
 * Scan every node's `parameters` blob and `notes` field for real-looking
 * credentials. Returns the first hit (we don't need to enumerate all — one
 * hit is enough to fail the request).
 *
 * Returns null when clean.
 *
 * Implementation: stringify each node's `parameters` + `notes` and regex-
 * scan the resulting blob. We avoid recursive object walks because the cost
 * is roughly the same and JSON.stringify handles arbitrary nesting cleanly.
 */
export function detectCredentialLeak(
  workflow: ParsedN8nWorkflow,
): CredentialLeakHit | null {
  for (const node of workflow.nodes) {
    const scanText =
      JSON.stringify(node.parameters ?? {}) +
      ' ' +
      (node.notes ?? '');

    for (const pat of CREDENTIAL_PATTERNS) {
      if (pat.test(scanText)) {
        return { nodeName: node.name, pattern: pat.source };
      }
    }
  }
  return null;
}
