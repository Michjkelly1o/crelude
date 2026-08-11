/**
 * Deterministic Alternative-tools (ADR) builder for the Templates Collection.
 *
 * Pure function. Takes a `Template` and emits
 * `Record<incumbentToolId, CachedAlternative[]>` for every tool in the
 * canonical_stack that has a meaningful comparison cluster. The result
 * matches the inline shape `TemplateBody.architecture_decisions`
 * expects — Phase C wired the hydration into `ResultTabs` →
 * `useArchDecisionsCache`, so the side panel opens instantly with zero
 * LLM calls.
 *
 * What lives here vs. what lives elsewhere:
 *   - **Tradeoff strings** (the 1-line "when would you prefer this alt
 *     over the incumbent") are hand-authored in `TRADEOFFS` below.
 *     This is the only judgement-loaded content the builder owns.
 *   - **Candidate sets** (which alternatives apply to which incumbent)
 *     are read from `lib/catalog/comparison-clusters.ts` — the SAME
 *     source the live ADR route uses. No duplication.
 *   - **display_name / docs_url / category_label / tier_badge** are
 *     read from the live catalog (`getToolByIdFull`) — keeps the
 *     template's panel pixel-identical to the live panel.
 *
 * Tools NOT covered:
 *   - Custom-stack entries (e.g. Liveblocks) — the ADR feature is
 *     catalog-only (per Phase A decision). Skipped here.
 *   - Tools with no comparison cluster AND no hand-authored override
 *     (e.g. `dub`, where the catalog has no real comparable) — left
 *     out of the result Record. The side panel for those tools shows
 *     no card, matching the "no alternatives" fallback the runtime
 *     produces when its pool is empty.
 *
 * Server-only: imports the catalog (`getToolByIdFull`) and the
 * comparison-clusters constant.
 */
import 'server-only';

import { COMPARISON_CLUSTERS } from '@/lib/catalog/comparison-clusters';
import { getToolByIdFull } from '@/lib/catalog/lookup-server';
import { CATEGORY_LABELS, type ToolCategoryId } from '@/lib/catalog/types';
import {
  expandCanonicalStackEntries,
} from '@/lib/schemas/project-plan';
import type { CachedAlternative } from '@/lib/architecture-decisions/schemas';
import type { Template } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Per-incumbent overrides
//
// For incumbents not in COMPARISON_CLUSTERS (e.g. `upstash-qstash`), we add
// a hand-picked candidate list here so template-mode still surfaces
// meaningful alternatives. This is additive — incumbents that already have
// a cluster are NOT overridden.
// ─────────────────────────────────────────────────────────────────────────────

const CLUSTER_OVERRIDES: Readonly<Record<string, readonly string[]>> = {
  // QStash is a fan-out / scheduled-job mechanism. Inngest and Trigger.dev
  // are the closest developer-first job platforms in the catalog; n8n is
  // the no-code fallback when the team would rather configure than code.
  'upstash-qstash': ['inngest', 'trigger-dev', 'n8n'],
};

// ─────────────────────────────────────────────────────────────────────────────
// Tradeoff bank
//
// One sentence per (incumbent, alternative) pair, 20-120 chars (enforced
// by `cachedAlternativeZod.tradeoff`). Frame each tradeoff from the
// user's perspective on their own project: "Pick when X" / "Better when
// Y" — no internal system terms.
//
// Missing pairs degrade gracefully: the builder filters out alternatives
// that have no tradeoff entry, then writes the rest. This avoids
// shipping a tradeoff-shaped sentence that doesn't actually compare the
// two tools, which would be the worst failure mode.
// ─────────────────────────────────────────────────────────────────────────────

const TRADEOFFS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // Frontend meta-frameworks
  'next-js': {
    remix: 'Pick when nested-routing + form-driven loaders fit better than App Router conventions.',
    astro: 'Pick when most pages are content-heavy and you want zero JS shipped by default.',
    qwik: 'Pick when first-paint time on slow networks is the dominant constraint.',
    svelte: 'Pick when bundle size matters more than the React ecosystem you already know.',
  },

  // Database — BaaS bundles
  supabase: {
    firebase: 'Pick when realtime sync matters more than SQL ergonomics and row-level security.',
    appwrite: 'Self-hostable; pick when the BaaS shape is right but you need full data sovereignty.',
    nhost: 'GraphQL-first via Hasura; pick when the frontend prefers GraphQL over PostgREST.',
  },

  // Auth — managed SaaS
  clerk: {
    kinde: 'Pick when SaaS pricing per active user beats Clerk at your expected scale.',
    stytch: 'Pick when you need passwordless-first flows (magic link, WebAuthn) over Clerk components.',
    'supabase-auth': 'Pick when you are already on Supabase and want one vendor for DB + auth.',
    'auth-js': 'Open-source and self-hostable; pick when you must own the auth code path end-to-end.',
  },

  // Frontier text-generation
  'openai-api': {
    'anthropic-claude-api': 'Pick when long-context reasoning or stricter safety defaults matter more than tooling depth.',
    'google-gemini-api': 'Pick when you need first-class multimodal grounding tied to Google services.',
    'deepseek-api': 'Pick when token cost dominates and reasoning-tier quality is good enough.',
    'mistral-ai-api': 'Pick when EU data residency or open-weight on-prem deploy is a hard requirement.',
  },

  // Payments — gateways
  stripe: {
    'lemon-squeezy': 'Merchant of record; pick to offload sales tax and VAT entirely for digital goods.',
    paddle: 'Merchant of record; pick for global tax handling when selling software at scale.',
    mollie: 'Pick when European payment methods (iDEAL, Bancontact, SEPA) drive most of the revenue.',
    braintree: 'Pick when PayPal-backed flows and existing PayPal infrastructure are non-negotiable.',
  },

  // Email — transactional
  resend: {
    postmark: 'Pick when years of deliverability reputation matter more than React Email ergonomics.',
    mailpace: 'Pick when budget is tight and EU data hosting is required.',
    plunk: 'Open-source self-hostable; pick when you want full control over the sending stack.',
    sendgrid: 'Pick when marketing campaigns and template managers will outweigh transactional volume.',
  },

  // Vector DBs
  pinecone: {
    qdrant: 'Open-source and self-hostable; pick when you need to run vectors in your own VPC.',
    chroma: 'Pick when prototyping locally and you want zero infra until production hardening.',
    weaviate: 'Pick when hybrid keyword + vector search and built-in classification matter most.',
  },

  // Storage — object storage / file uploads
  'cloudflare-r2': {
    uploadthing: 'Pick when you want client-upload + auth wiring out of the box, not just raw object storage.',
    cloudinary: 'Pick when you need media transformation (resize, format, watermark) at the CDN edge.',
    imagekit: 'Pick when image-focused transformations and a generous free tier matter more than throughput.',
  },

  // Observability
  sentry: {
    datadog: 'Pick when APM + infra metrics + logs need to live next to errors in one platform.',
    logrocket: 'Pick when session replay tied to errors matters more than the broader Sentry SDK breadth.',
  },

  // Edge runtimes
  'cloudflare-workers': {
    'deno-deploy': 'Pick when native Web APIs and TypeScript-first ergonomics matter more than the Cloudflare network.',
    vercel: 'Pick when edge functions next to your Next.js deploy outweigh raw worker concurrency limits.',
  },

  // Workflow automation
  n8n: {
    zapier: 'Pick when non-engineers will own the automations and the marketplace breadth matters.',
    'make-com': 'Pick when visual scenarios with branching logic feel cleaner than n8n node graphs.',
    kestra: 'Pick when data-pipeline orchestration (DAGs, retries, backfill) outweighs SaaS integrations.',
    windmill: 'Open-source code-first runner; pick when scripts in Python or TS beat clicking through nodes.',
  },

  // Voice — TTS / STT
  'elevenlabs-api': {
    'stability-ai': 'Pick when generative audio (music, ambience) matters more than human-voice cloning quality.',
  },

  // Image generation
  'stability-ai': {
    midjourney: 'Pick when art-direction quality outweighs API ergonomics; expect a Discord-based workflow.',
    replicate: 'Pick when you want to hot-swap between many open-weight image models behind one API.',
  },

  // Job queue / scheduled jobs (override)
  'upstash-qstash': {
    inngest: 'Pick when event-driven step functions with retries and fanout fit better than simple HTTP enqueue.',
    'trigger-dev': 'Pick when long-running background jobs with React-flavored dashboards matter most.',
    n8n: 'Pick when non-engineers will own job authoring and a visual editor outweighs code-first wiring.',
  },
};

const MAX_ALTERNATIVES_PER_TOOL = 4;

// ─────────────────────────────────────────────────────────────────────────────
// Builder
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build the inline `architecture_decisions` map for a template.
 *
 * Pure. Safe to call at module load.
 */
export function buildTemplateArchDecisions(
  template: Template,
): Record<string, CachedAlternative[]> {
  const { catalogIds } = expandCanonicalStackEntries(template.meta.canonical_stack);
  const out: Record<string, CachedAlternative[]> = {};

  for (const incumbentId of catalogIds) {
    const alternatives = buildAlternativesFor(incumbentId);
    if (alternatives.length === 0) continue;
    out[incumbentId] = alternatives;
  }

  return out;
}

function buildAlternativesFor(incumbentId: string): CachedAlternative[] {
  // Candidate ids — cluster first, then override fallback. We don't
  // merge: an incumbent listed in BOTH (which never happens today)
  // would take the cluster verbatim.
  const candidateIds =
    COMPARISON_CLUSTERS[incumbentId] ?? CLUSTER_OVERRIDES[incumbentId] ?? [];
  if (candidateIds.length === 0) return [];

  const tradeoffBank = TRADEOFFS[incumbentId];
  if (!tradeoffBank) return [];

  const out: CachedAlternative[] = [];
  for (const altId of candidateIds) {
    if (out.length >= MAX_ALTERNATIVES_PER_TOOL) break;

    const tradeoff = tradeoffBank[altId];
    if (!tradeoff) continue; // No copy authored for this pair → skip rather than ship a generic.

    const tool = getToolByIdFull(altId);
    if (!tool) continue; // Catalog drift safety net.

    out.push({
      tool_id: altId,
      display_name: tool.displayName,
      tradeoff,
      docs_url: tool.documentation || null,
      category_label: CATEGORY_LABELS[tool.category as ToolCategoryId] ?? null,
      tier_badge: tool.tierBadge ?? null,
    });
  }

  return out;
}
