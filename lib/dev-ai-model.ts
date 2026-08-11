/**
 * Dev-only AI model override storage.
 *
 * Used by the model-comparison dropdown in `PromptInput` to persist
 * the selected model in `localStorage` so EVERY feature in the app
 * (blueprint generation, AI Prompts, Architecture Decisions, Database
 * Schema, n8n Scaffold) routes through the same model on the next
 * request — not just the blueprint generation that originally set it.
 *
 * Without this shared storage, switching models in the dropdown would
 * only affect the next /api/generate call; clicking AI Prompts after
 * would still go to the env-default model and the comparison would be
 * apples-to-oranges.
 *
 * **Production safety (three layers):**
 *
 *   1. Every read/write is no-op in non-dev environments (the
 *      `process.env.NODE_ENV` check below). `process.env.NODE_ENV` is
 *      a build-time constant in Next.js — production bundles tree-
 *      shake the whole branch out.
 *   2. The routes that consume the override ALSO re-check
 *      `process.env.NODE_ENV === 'development'` server-side before
 *      forwarding to `generateStructured` — a manipulated client can't
 *      sneak a model selection into a production deployment.
 *   3. The localStorage key is namespaced with a `__dev_` prefix so it
 *      stands out as obviously non-production state if it ever leaks
 *      via a debug dump.
 */

const STORAGE_KEY = '__dev_ai_model_override';

/**
 * Read the currently-selected dev model. Returns `undefined` in
 * production or when no override is set.
 *
 * Safe to call from anywhere — guards against SSR (`window` undefined)
 * and non-dev environments at runtime.
 */
export function getDevAiModel(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  if (process.env.NODE_ENV !== 'development') return undefined;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v && v.length > 0 ? v : undefined;
  } catch {
    // Private mode / disabled storage — best-effort.
    return undefined;
  }
}

/**
 * Set the dev model override. Pass empty string (or null) to clear and
 * fall back to the env-resolved default.
 *
 * No-op in production or during SSR.
 */
export function setDevAiModel(model: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  if (process.env.NODE_ENV !== 'development') return;
  try {
    if (model && model.length > 0) {
      window.localStorage.setItem(STORAGE_KEY, model);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* see getDevAiModel */
  }
}
