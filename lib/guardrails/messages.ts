/** User-facing copy for guardrail failures (no raw Zod / stack traces). */
export const GUARDRAIL_MESSAGES = {
  INPUT_BLOCKED:
    'That message could not be accepted for security reasons. Please describe your product, automation, or technical goal in plain language, without system-style instructions.',
  INPUT_TOO_LONG: 'Your project description is too long. Please shorten it and try again.',
  OUTPUT_INVALID:
    'The generated blueprint could not be verified. Please try again with a shorter or clearer description.',
  BAD_REQUEST: 'The request was invalid. Check your inputs and try again.',
  SERVER_ERROR: 'Something went wrong on our side. Please try again in a moment.',
  /** Set `OPENAI_API_KEY` in `.env.local` (local) or the host’s env (production). */
  OPENAI_KEY_MISSING:
    'OpenAI is not configured: add OPENAI_API_KEY to your environment and restart the dev server.',
} as const;

export type GuardrailErrorCode =
  | 'INPUT_BLOCKED'
  | 'INPUT_TOO_LONG'
  | 'INPUT_INVALID'
  | 'OUTPUT_INVALID'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR'
  | 'OPENAI_KEY_MISSING'
  | 'OPENAI_UPSTREAM';
