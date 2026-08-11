/**
 * Dev-only `reasoning_effort` override storage.
 *
 * Mirrors `lib/dev-ai-model.ts`: persists the user's pick from the
 * reasoning-effort dropdown in PromptInput to `localStorage` so EVERY
 * feature route (blueprint generation, AI Prompts, ADR, DB Schema, n8n
 * scaffold) sends the same effort to the model on the next request.
 *
 * Only meaningful for OpenAI reasoning-class models (gpt-5 family +
 * o1/o3/o4). Non-reasoning models silently ignore the field, so leaving
 * `'low'` or `'minimal'` selected while switching to gpt-4.1-mini is
 * harmless.
 *
 * **Production safety (three layers — identical posture to dev-ai-model):**
 *   1. Read/write no-op in non-dev environments (tree-shaken at build
 *      time by Next.js's `process.env.NODE_ENV` constant).
 *   2. Routes that read the override re-check `NODE_ENV === 'development'`
 *      server-side before forwarding to `generateStructured`.
 *   3. Namespaced storage key so it stands out as non-production state.
 */

import type { AIReasoningEffort } from '@/lib/ai';

const STORAGE_KEY = '__dev_ai_reasoning_effort';

const VALID: ReadonlySet<AIReasoningEffort> = new Set<AIReasoningEffort>([
  'minimal',
  'low',
  'medium',
  'high',
]);

/**
 * Read the currently-selected reasoning effort. Returns `undefined` in
 * production, during SSR, when nothing is set, or when stored value is
 * unrecognized (e.g. a value from a future schema after a downgrade).
 */
export function getDevAiReasoningEffort(): AIReasoningEffort | undefined {
  if (typeof window === 'undefined') return undefined;
  if (process.env.NODE_ENV !== 'development') return undefined;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (!v) return undefined;
    return VALID.has(v as AIReasoningEffort)
      ? (v as AIReasoningEffort)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Set the reasoning effort. Pass `null` / `undefined` / empty string to
 * clear and fall back to OpenAI's server-side default (`'medium'`).
 * No-op in production / SSR.
 */
export function setDevAiReasoningEffort(
  effort: AIReasoningEffort | null | undefined,
): void {
  if (typeof window === 'undefined') return;
  if (process.env.NODE_ENV !== 'development') return;
  try {
    if (effort && VALID.has(effort)) {
      window.localStorage.setItem(STORAGE_KEY, effort);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* see getDevAiReasoningEffort */
  }
}
