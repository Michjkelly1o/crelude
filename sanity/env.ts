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
/**
 * Trim whitespace AND surrounding quotes. Guards against env values pasted
 * WITH quotes into a host like Vercel (e.g. `"bgn2kkbu"`) — Vercel keeps them
 * literally, and Sanity then rejects the id with "projectId can only contain
 * a-z, 0-9 and dashes", crashing the build. Locally, Next strips quotes from
 * .env files, so the bug only shows up in prod.
 */
function cleanEnv(v: string | undefined): string {
  return (v ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
}

export const projectId = cleanEnv(process.env.NEXT_PUBLIC_SANITY_PROJECT_ID);
export const dataset = cleanEnv(process.env.NEXT_PUBLIC_SANITY_DATASET);

/** Server-only. Undefined is fine — published reads don't need it. */
export const readToken = process.env.SANITY_API_READ_TOKEN;

/**
 * True only when the project is configured with a VALID project id (Sanity
 * ids are lowercase alphanumeric + dashes) AND a dataset. Validating the
 * FORMAT — not just presence — means a placeholder, typo, or leftover-quoted
 * value degrades to the static Help Center fallback instead of throwing at
 * build time. Every module that touches Sanity checks this first.
 */
const PROJECT_ID_RE = /^[a-z0-9-]+$/;
export const isSanityConfigured =
  PROJECT_ID_RE.test(projectId) && dataset.length > 0;
