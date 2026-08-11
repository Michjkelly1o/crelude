/**
 * Central registry of capability tags used across the product catalog.
 *
 * Why this file exists: capability tags drive feature detection (the
 * Database Schema modal, the n8n scaffold ⚡ badge, the architect's
 * "this stack covers X but not Y" rules). Before this registry, a typo
 * like `'export-n8n-json'` vs `'export_n8n_json'` would silently disable
 * the badge — no compile-time check, no runtime warning.
 *
 * The list below is the AUTHORITATIVE set of capabilities. Adding a new
 * tag MUST happen here first, then sync-catalog will reject any catalog
 * row that references an unknown tag at write time (lib/catalog/sync-
 * catalog.ts is the enforcement point — see [scripts/sync-catalog.ts]
 * Phase 6.13). At read time, consumers can use `isKnownCapability(tag)`
 * to gate behavior on the contract — or `capabilityEnum.safeParse(tag)`
 * for a Zod-level check.
 *
 * Categorization in the array below is purely for human readability —
 * the runtime contract is "the tag is one of these strings."
 */

import { z } from 'zod';

export const KNOWN_CAPABILITIES = [
  // ─── Architecture roles ────────────────────────────────────────────
  'frontend-framework',
  'backend-framework',
  'api-framework',
  'api-routes',
  'spa-framework',
  'ssr-framework',
  'ssg-framework',
  'edge-framework',
  'compiler-framework',
  'full-stack-no-code',

  // ─── Hosting & infra ───────────────────────────────────────────────
  'paas',
  'baas',
  'serverless-hosting',
  'serverless-compute',
  'static-hosting',
  'edge-hosting',
  'container-hosting',
  'video-hosting',

  // ─── Build & dev tooling ───────────────────────────────────────────
  'build-tool',
  'dev-server',
  'ci-cd',
  'ci-cd-pipeline',
  'component-testing',
  'documentation',
  'diagram-builder',
  'headless-browser',

  // ─── UI / design ───────────────────────────────────────────────────
  'ui-components',
  'css-framework',
  'headless-ui',
  'ai-ui-generation',
  'vector-design',
  'visual-site-builder',
  'internal-tools-builder',

  // ─── Databases & schemas ───────────────────────────────────────────
  'sql-db',
  'nosql-db',
  'cache-db',
  'vector-db',
  'object-storage',
  'schema-sql',
  'schema-nosql',
  'schema-custom',

  // ─── Auth ──────────────────────────────────────────────────────────
  'auth-managed',
  'auth-self-hosted',
  'b2b-auth',
  'passwordless',

  // ─── Workflow / automation ─────────────────────────────────────────
  'workflow-builder',
  'code-first-automation',
  'background-jobs',
  'export-n8n-json',

  // ─── Payments / commerce ───────────────────────────────────────────
  'payment-gateway',
  'subscription-billing',
  'merchant-of-record',
  'in-app-purchases',

  // ─── Email & messaging ─────────────────────────────────────────────
  'transactional-email',
  'marketing-email',
  'email-templates',
  'inbound-email-parsing',
  'newsletter-management',
  'sms-messaging',
  'voice-calling',

  // ─── AI / LLMs ─────────────────────────────────────────────────────
  'text-generation',
  'image-generation',
  'audio-generation',
  'video-generation',
  'multimodal-inference',
  'model-hosting',
  'llm-routing',
  'llm-observability',
  'rag-specialized',
  'web-search-integration',
  'ai-data-extraction',

  // ─── Content & CMS ─────────────────────────────────────────────────
  'cms',
  'headless-cms',
  'visual-cms',
  'code-first-cms',
  'publishing-platform',
  'structured-content',
  'marketing-assets',

  // ─── Analytics & monitoring ────────────────────────────────────────
  'web-analytics',
  'product-analytics',
  'error-tracking',
  'apm-observability',
  'session-replay',
  'feature-flags',
  'infrastructure-monitoring',

  // ─── Data ingest ───────────────────────────────────────────────────
  'web-scraping',
  'media-processing',
] as const;

/** Single capability tag — narrowed string union of every known tag. */
export type Capability = (typeof KNOWN_CAPABILITIES)[number];

/** Zod enum for runtime validation (sync-catalog uses this at write time). */
export const capabilityEnum = z.enum(KNOWN_CAPABILITIES);

/** Frozen set for O(1) `has` checks at read time. */
const KNOWN_SET = new Set<string>(KNOWN_CAPABILITIES);

/**
 * Type guard for capability tags. Narrows `string` → `Capability` when
 * the input is a known tag. Use this anywhere downstream feature
 * detection compares against a capability constant — it guarantees the
 * comparison goes against the union type, so a typo in either operand
 * is a TypeScript error.
 */
export function isKnownCapability(tag: string): tag is Capability {
  return KNOWN_SET.has(tag);
}

/**
 * Validate an array of capability tags (e.g. from one catalog row).
 * Returns `{ ok: true, value }` on success, or `{ ok: false, unknown }`
 * with the list of offending tags on failure. Designed for the sync
 * script (Phase 6.13) to produce a useful "row N has unknown tags X, Y"
 * error message instead of a raw Zod dump.
 */
export function validateCapabilities(
  tags: readonly string[] | null | undefined,
):
  | { ok: true; value: Capability[] }
  | { ok: false; unknown: string[] } {
  if (tags == null) return { ok: true, value: [] };
  const unknown = tags.filter((t) => !KNOWN_SET.has(t));
  if (unknown.length > 0) return { ok: false, unknown };
  return { ok: true, value: tags as Capability[] };
}
