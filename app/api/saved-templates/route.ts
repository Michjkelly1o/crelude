/**
 * GET  /api/saved-templates           — list the signed-in user's bookmarked template ids.
 * POST /api/saved-templates           — bookmark a template ({ template_id }).
 *
 * The DELETE for a specific bookmark lives at /api/saved-templates/[template_id].
 *
 * All routes require a Clerk session and only touch rows where `user_id = clerk userId`.
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';
import { getTemplateById } from '@/lib/templates/lookup';

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('saved_templates')
      .select('template_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      // Audit § 3.3 — see POST for the 503-vs-500 split rationale.
      console.error('[/api/saved-templates GET] supabase select failed:', error);
      Sentry.captureException(error, {
        tags: { route: 'saved-templates', method: 'GET', phase: 'supabase-select' },
      });
      return NextResponse.json(
        { error: 'Could not load saved templates, please try again.' },
        { status: 503, headers: { 'Retry-After': '5' } },
      );
    }
    return NextResponse.json({ saved_templates: data ?? [] });
  } catch (err) {
    console.error('[/api/saved-templates GET] unexpected:', err);
    Sentry.captureException(err, {
      tags: { route: 'saved-templates', method: 'GET', phase: 'unexpected' },
    });
    return NextResponse.json({ error: 'Could not load saved templates' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const b = (body ?? {}) as { template_id?: unknown };
  const templateId = typeof b.template_id === 'string' ? b.template_id.trim() : '';
  if (!templateId) {
    return NextResponse.json({ error: 'Missing template_id' }, { status: 400 });
  }
  // Guard: only allow bookmarking templates the curated catalog actually contains.
  if (!getTemplateById(templateId)) {
    return NextResponse.json({ error: 'Unknown template' }, { status: 404 });
  }

  try {
    const supabase = getServiceSupabase();
    // Composite PK (user_id, template_id) — re-save is a no-op via upsert.
    const { error } = await supabase
      .from('saved_templates')
      .upsert(
        { user_id: userId, template_id: templateId },
        { onConflict: 'user_id,template_id', ignoreDuplicates: true }
      );
    if (error) {
      // Audit § 3.3 — Supabase transient errors get 503 + Retry-After
      // so the client can distinguish "retry won't help" (404 above) /
      // "true server bug" (500 below) / "transient — retry" (503 here).
      // The old 500-for-everything path conflated the three.
      console.error('[/api/saved-templates POST] supabase upsert failed:', error);
      Sentry.captureException(error, {
        tags: { route: 'saved-templates', method: 'POST', phase: 'supabase-upsert' },
      });
      return NextResponse.json(
        { error: 'Could not save template, please try again.' },
        { status: 503, headers: { 'Retry-After': '5' } },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[/api/saved-templates POST] unexpected:', err);
    Sentry.captureException(err, {
      tags: { route: 'saved-templates', method: 'POST', phase: 'unexpected' },
    });
    return NextResponse.json({ error: 'Could not save template' }, { status: 500 });
  }
}
