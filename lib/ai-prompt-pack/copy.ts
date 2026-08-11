/**
 * Single source of truth for every user-facing string in the
 * AI Prompts feature.
 *
 * The disclaimer appears in TWO spots — the modal banner AND the top of
 * the downloaded `.md` file (spec § 10.9). Both read this constant so
 * they never drift.
 *
 * Per the [UI Copy Principles](../../docs/UI-Copy-Principles.md): no
 * mention of "the catalog", "the LLM", "candidate pool", etc.
 */

/**
 * The disclaimer banner copy. Appears VERBATIM in:
 *   - the modal banner ([AiPromptsModal])
 *   - the rendered markdown's header ([lib/ai-prompt-pack/markdown.ts])
 *
 * Single string → no drift between modal + file.
 */
export const AI_PROMPTS_DISCLAIMER =
  "Review before pasting into your AI tool — the output is a starting point, not shipping code.";

/** Modal header subtitle. */
export const AI_PROMPTS_MODAL_SUBTITLE = 'Build plan for your AI coding tool.';

/**
 * Rendered into the markdown file when the user's stack has no matching
 * convention lock (spec § 4.2 + § 12). Surfaced in two spots:
 *   - inline in the markdown's `## Conventions` section
 *   - as a toolbar badge in the modal
 */
export const NO_CONVENTION_LOCK_NOTE =
  'No convention notes authored for this stack yet — verify library versions against current docs.';

/** User-facing error copy. All must obey UI Copy Principles. */
export const AI_PROMPTS_ERRORS = {
  /** LLM call / safety contract failure. */
  GENERATION_FAILED: "Couldn't load AI prompts. Try again in a moment.",
  /** Cache write failure after a successful generation. */
  CACHE_WRITE_FAILED: "We loaded the prompts but couldn't save them. Try again.",
  /** Concurrent-write contention exhausted. */
  CACHE_RACE_EXHAUSTED:
    'High concurrent activity prevented us from caching. Try again.',
  /** Blueprint exists but has no tech stack. */
  EMPTY_STACK:
    "This blueprint doesn't have a tech stack yet. Generate a new blueprint to use this feature.",
  /** Blueprint has a stack but no workflow nodes. */
  EMPTY_WORKFLOW: 'This blueprint has no workflow steps yet.',
  /**
   * Per-Version Caches (Phase 2) — the past version being previewed
   * never had AI Prompts generated when it was the current version, so
   * `version_caches` has no entry for it. The route returns 404 with
   * this copy; Phase 3 turns it into a disabled-button + tooltip in
   * the UI (instead of an error toast). Until Phase 3 ships the user
   * sees the message verbatim — kept short + actionable.
   */
  VERSION_HAS_NO_CACHE:
    "AI Prompts weren't generated for this version. Promote it to use AI Prompts.",
  /**
   * The client sent a `version_id` that doesn't exist on the blueprint
   * (e.g., stale browser state after the user pruned a version, or a
   * hand-crafted request). 422 — never happens on the happy path.
   */
  UNKNOWN_VERSION: 'Version not found for this blueprint.',
} as const;
