/**
 * Curated, pre-generated blueprints surfaced in the Templates Collection.
 *
 * This file is the barrel — each template lives in its own file under
 * `lib/templates/entries/<template_id>.ts`. Adding template #11 is one
 * new entry file + one line in the array below.
 *
 * AUTHORING:
 *   - Each entry's `body.executive_blueprint_md`, `technical_blind_spots_md`,
 *     and `estimated_time_to_mvp_md` are the only narrative you write by hand.
 *   - Financial Forecast / Recommended Stack / Docs & Learning Path are
 *     ASSEMBLED at render time from `meta.canonical_stack` using the SAME
 *     helpers the live pipeline uses (see `lib/templates/lookup.ts`).
 *   - `body.workflow_graph` is a hand-crafted React Flow payload (primary
 *     nodes + tool nodes + dependency edges).
 *   - `body.ai_prompts` + `body.architecture_decisions` are auto-populated
 *     at module load by `lookup.ts` from the deterministic builders —
 *     do NOT hand-author unless you intentionally want to override.
 *   - Bump `schema_version` in `lib/templates/types.ts` if the Template
 *     shape changes.
 *
 * WHY barrel + per-entry files (not one big file):
 *   - Reviewable in isolation — diffs scope to the template that changed.
 *   - Adding a template = `git add entries/<id>.ts` + one array line.
 *   - Per-template git history surfaces in `git log <file>`.
 *
 * IMPORTANT: this file must stay free of `server-only` deps. The
 * `/templates` list page is a Client Component (`'use client'`) that
 * imports `TEMPLATES` directly to render the gallery. The inline
 * `body.ai_prompts` + `body.architecture_decisions` are populated by
 * `lib/templates/lookup.ts` (server-only) — NOT here — to preserve the
 * dual-environment import contract.
 *
 * Full how-to: `docs/MAINTAINER_GUIDE.md` § Templates.
 */

import type { Template } from '@/lib/templates/types';

import { AI_DOCUMENT_INTELLIGENCE } from '@/lib/templates/entries/ai-document-intelligence';
import { MARKETPLACE_STRIPE_CONNECT } from '@/lib/templates/entries/marketplace-stripe-connect';
import { REALTIME_COLLABORATIVE_WORKSPACE } from '@/lib/templates/entries/realtime-collaborative-workspace';
import { AI_VOICE_SUPPORT_AGENT } from '@/lib/templates/entries/ai-voice-support-agent';
import { AI_CONTENT_PRODUCTION_STUDIO } from '@/lib/templates/entries/ai-content-production-studio';
import { WEBHOOK_ORCHESTRATION_PLATFORM } from '@/lib/templates/entries/webhook-orchestration-platform';
import { AFFILIATE_PROGRAM_MANAGEMENT } from '@/lib/templates/entries/affiliate-program-management';
import { AI_TRANSLATION_LOCALIZATION } from '@/lib/templates/entries/ai-translation-localization';
import { SUBSCRIPTION_BOX_FULFILLMENT } from '@/lib/templates/entries/subscription-box-fulfillment';
import { EVENT_TICKETING_QR_ACCESS } from '@/lib/templates/entries/event-ticketing-qr-access';
import { AI_LEAD_ENRICHMENT_SCRAPING } from '@/lib/templates/entries/ai-lead-enrichment-scraping';
import { VIDEO_COURSE_ADAPTIVE_STREAMING } from '@/lib/templates/entries/video-course-adaptive-streaming';
import { B2B_SAAS_WORKSPACE_BILLING_AUDIT } from '@/lib/templates/entries/b2b-saas-workspace-billing-audit';
import { HEADLESS_ECOMMERCE_PIM } from '@/lib/templates/entries/headless-ecommerce-pim';
import { AI_OBSERVABILITY_DASHBOARD } from '@/lib/templates/entries/ai-observability-dashboard';
import { CREATOR_NEWSLETTER_PAYWALL_ANALYTICS } from '@/lib/templates/entries/creator-newsletter-paywall-analytics';
import { AI_MEETING_NOTES_ACTION_SYNC } from '@/lib/templates/entries/ai-meeting-notes-action-sync';
import { AGENCY_CLIENT_PORTAL_PROPOSALS_ESIGN } from '@/lib/templates/entries/agency-client-portal-proposals-esign';
import { BOOKINGS_SCHEDULING_SAAS } from '@/lib/templates/entries/bookings-scheduling-saas';
import { AI_CODE_REVIEW_GITHUB_SERVICE } from '@/lib/templates/entries/ai-code-review-github-service';

export const TEMPLATES: Template[] = [
  AI_DOCUMENT_INTELLIGENCE,
  MARKETPLACE_STRIPE_CONNECT,
  REALTIME_COLLABORATIVE_WORKSPACE,
  AI_VOICE_SUPPORT_AGENT,
  AI_CONTENT_PRODUCTION_STUDIO,
  WEBHOOK_ORCHESTRATION_PLATFORM,
  AFFILIATE_PROGRAM_MANAGEMENT,
  AI_TRANSLATION_LOCALIZATION,
  SUBSCRIPTION_BOX_FULFILLMENT,
  EVENT_TICKETING_QR_ACCESS,
  AI_LEAD_ENRICHMENT_SCRAPING,
  VIDEO_COURSE_ADAPTIVE_STREAMING,
  B2B_SAAS_WORKSPACE_BILLING_AUDIT,
  HEADLESS_ECOMMERCE_PIM,
  AI_OBSERVABILITY_DASHBOARD,
  CREATOR_NEWSLETTER_PAYWALL_ANALYTICS,
  AI_MEETING_NOTES_ACTION_SYNC,
  AGENCY_CLIENT_PORTAL_PROPOSALS_ESIGN,
  BOOKINGS_SCHEDULING_SAAS,
  AI_CODE_REVIEW_GITHUB_SERVICE,
];
