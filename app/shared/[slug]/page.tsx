/**
 * /shared/[slug] — public read-only view of a shared blueprint.
 *
 * Server Component. Fetches the blueprint directly from Supabase using
 * the same public filter (`is_public = true AND share_slug = :slug`) as
 * the `GET /api/shared/[slug]` route — a slug pointing at a revoked
 * share renders the friendly 404 page.
 *
 * Design choice: query the DB directly here instead of round-tripping
 * through the public API. Rationale:
 *   1. This IS a Server Component running in the same edge/node
 *      runtime that would host the API route — no meaningful boundary
 *      to cross.
 *   2. Skipping the HTTP hop shaves a request off cold-start latency.
 *   3. SSR content in the initial HTML gives the shared page a real
 *      title + description in the initial payload (better for link
 *      previews). See `generateMetadata` below.
 *
 * See:
 *   - `supabase/migration_public_share.sql` for the schema
 *   - `proxy.ts` — this route is public because `/shared/(.*)` is NOT
 *     in the `isProtectedRoute` matcher.
 *   - `components/shared/SharedBlueprintView.tsx` for the client shell
 */
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { getServiceSupabase } from '@/lib/supabase-server';
import { SharedBlueprintView } from '@/components/shared/SharedBlueprintView';
import type { Blueprint } from '@/lib/types';

type Params = { params: Promise<{ slug: string }> };

const SLUG_RE = /^[A-Za-z0-9]{12}$/;

/**
 * Fetch the public blueprint by slug OR return null. Used by BOTH the
 * page handler AND `generateMetadata` — cached across the two calls
 * within the same request via React's automatic dedup on identical
 * fetches / DB reads.
 */
async function fetchSharedBlueprint(slug: string): Promise<Blueprint | null> {
  if (!SLUG_RE.test(slug)) return null;
  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from('blueprints')
    .select('*')
    .eq('is_public', true)
    .eq('share_slug', slug)
    .maybeSingle();
  if (error || !data) return null;
  return data as Blueprint;
}

/**
 * Per-share-URL SEO metadata. Uses the blueprint's title so a link
 * shared in Slack / Twitter / iMessage renders a distinctive card
 * instead of the generic app title. Description falls back to a
 * short excerpt from the input_text.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const blueprint = await fetchSharedBlueprint(slug);
  if (!blueprint) {
    return {
      title: 'Blueprint not found — Crelude',
    };
  }
  const excerpt = blueprint.input_text.slice(0, 140).replace(/\s+/g, ' ');
  return {
    title: `${blueprint.title} — Crelude`,
    description: excerpt,
    openGraph: {
      title: blueprint.title,
      description: excerpt,
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title: blueprint.title,
      description: excerpt,
    },
  };
}

export default async function SharedBlueprintPage({ params }: Params) {
  const { slug } = await params;
  const blueprint = await fetchSharedBlueprint(slug);
  if (!blueprint) notFound();
  return <SharedBlueprintView blueprint={blueprint} />;
}
