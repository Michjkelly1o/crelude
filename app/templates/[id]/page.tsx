import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  buildTemplateBlueprint,
  getAllTemplates,
  getTemplateById,
} from '@/lib/templates/lookup';
import { buildTemplateArchDecisions } from '@/lib/templates/arch-decisions';
import { TemplateDetailView } from '@/components/templates/TemplateDetailView';

/** Pre-render the known template ids so the detail page is static-served. */
export function generateStaticParams() {
  return getAllTemplates().map((t) => ({ id: t.template_id }));
}

type Params = { params: Promise<{ id: string }> };

/**
 * Per-template SEO metadata (audit 2026-07-01, M1). Before this
 * shipped, every /templates/[id] page inherited the app-wide title
 * "Crelude — AI-Powered Technical Planning" — 20
 * pages sharing one title reads as duplicate content in Google's
 * eyes and Slack/iMessage previews couldn't distinguish templates.
 *
 * Each template now surfaces:
 *   - <title>  = "{Template Title} — Crelude"
 *   - <meta description> = the template's short description
 *   - OpenGraph + Twitter cards so shares surface the template name.
 *
 * Fields resolve during prerender (page is SSG via generateStaticParams)
 * so the metadata gets inlined into each template's static HTML.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const template = getTemplateById(id);
  if (!template) {
    return { title: 'Template not found — Crelude' };
  }
  const { title, description } = template.meta;
  const shortDescription = description.slice(0, 160).replace(/\s+/g, ' ');
  return {
    title: `${title} — Crelude`,
    description: shortDescription,
    openGraph: {
      title,
      description: shortDescription,
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: shortDescription,
    },
  };
}

export default async function TemplateDetailPage({ params }: Params) {
  const { id } = await params;
  const template = getTemplateById(id);
  if (!template) notFound();
  // Assemble the Blueprint server-side so the Client Component never has to
  // import the server-only pipeline (`assemble-markdown` -> `lookup-server`
  // -> `data.ts` with `import 'server-only'`). Page is a Server Component,
  // so the heavy catalog lookups happen during prerender — not in the browser.
  const blueprint = buildTemplateBlueprint(template);
  // Compute the "Why this, not that?" alternatives deterministically from
  // the catalog (server-only, no LLM). Baked into the prerendered HTML so
  // the ADR side panel works instantly for anonymous visitors clicking a
  // tool in the workflow diagram. See lib/templates/arch-decisions.ts.
  const archDecisions = buildTemplateArchDecisions(template);
  return (
    <TemplateDetailView
      template={template}
      blueprint={blueprint}
      archDecisions={archDecisions}
    />
  );
}
