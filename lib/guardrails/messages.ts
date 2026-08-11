/** User-facing copy for guardrail failures (no raw Zod / stack traces). */
export const GUARDRAIL_MESSAGES = {
  INPUT_BLOCKED:
    'That message could not be accepted for security reasons. Please describe your product, automation, or technical goal in plain language, without system-style instructions.',
  INPUT_TOO_LONG: 'Your project description is too long. Please shorten it and try again.',
  OUTPUT_INVALID:
    'The generated blueprint could not be verified. Please try again with a shorter or clearer description.',
  BAD_REQUEST: 'The request was invalid. Check your inputs and try again.',
  SERVER_ERROR: 'Something went wrong on our side. Please try again in a moment.',
  /**
   * Returned when the operator's deployment is missing one or more API
   * keys required for the user's current generation. The end-user copy
   * stays project-focused and routes them to support (per
   * `docs/UI-Copy-Principles.md`). Operator-actionable detail (which env
   * vars are missing, which call sites are affected) is captured in the
   * console + Sentry breadcrumb at the route layer — never in the
   * user-visible string. Locally-running developers see the missing env
   * vars in their terminal logs.
   */
  PROVIDER_KEY_MISSING:
    'Generation is temporarily unavailable. Please try again later, or contact support if this persists.',
  /**
   * The per-user daily quota check failed (Supabase count returned null —
   * transient outage or schema problem). We block the request rather than
   * fail-open so a sustained outage can't turn into unlimited paid LLM
   * calls per signed-in user. See `Production-Readiness-Audit-2026-06.md` § 1.1.
   */
  QUOTA_CHECK_FAILED:
    "We couldn't verify your remaining generations right now. Please try again in a moment.",
} as const;

export type GuardrailErrorCode =
  | 'INPUT_BLOCKED'
  | 'INPUT_TOO_LONG'
  | 'INPUT_INVALID'
  | 'OUTPUT_INVALID'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR'
  | 'PROVIDER_KEY_MISSING'
  | 'QUOTA_CHECK_FAILED'
  /**
   * The upstream LLM provider returned an error (auth, rate limit,
   * invalid model, etc). `AI_UPSTREAM` is intentionally provider-agnostic
   * so swapping DeepSeek ↔ OpenAI ↔ Anthropic doesn't churn this enum.
   */
  | 'AI_UPSTREAM';
