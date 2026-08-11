/**
 * Sanity environment configuration.
 *
 * Reads the 3 public values + 1 secret token from env (set in
 * `.env.local` + Vercel).
 *
 *   NEXT_PUBLIC_SANITY_PROJECT_ID  — your project id (e.g. "ab12cd34")
 *   NEXT_PUBLIC_SANITY_DATASET     — usually "production"
 *   NEXT_PUBLIC_SANITY_API_VERSION — a date string, pins the API shape
 *   SANITY_API_READ_TOKEN          — optional; only needed to read DRAFTS
 *
 * GRACEFUL-DEGRADATION: unlike the stock Sanity template (which throws
 * on missing env), we DON'T throw. If the project isn't configured yet,
 * `isSanityConfigured` is false, the query layer returns empty results,
 * and the /help hub renders its static fallback instead of crashing the
 * build. The moment the env vars are present, everything lights up.
 *
 * The public values are safe in the browser (Sanity's model — projectId
 * + dataset aren't secrets; access is controlled by dataset visibility
 * + tokens). The read token is server-only.
 */

export const apiVersion =
  process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2024-10-01';

/**
 * Empty-string fallbacks so importing this module never throws at build
 * time. Real values arrive via env. `isSanityConfigured` is the gate the
 * rest of the code checks before hitting the Sanity API.
 */
export const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? '';
export const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET ?? '';

/** Server-only. Undefined is fine — published reads don't need it. */
export const readToken = process.env.SANITY_API_READ_TOKEN;

/**
 * True only when both required public values are present. Everything
 * that talks to Sanity checks this first and no-ops gracefully when false.
 */
export const isSanityConfigured = projectId.length > 0 && dataset.length > 0;
