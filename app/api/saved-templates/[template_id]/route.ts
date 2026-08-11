/**
 * DELETE /api/saved-templates/:template_id — remove the bookmark.
 *
 * Auth-gated; only touches rows where `user_id = clerk userId`. Returns 404
 * when no matching row exists (id never bookmarked, or already removed).
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';

type Params = { params: Promise<{ template_id: string }> };

/** Templates use kebab-case slugs from `lib/templates/data.ts`. */
const TEMPLATE_ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/i;

export async function DELETE(_req: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  const { template_id } = await params;
  if (!TEMPLATE_ID_RE.test(template_id)) {
    return NextResponse.json({ error: 'Invalid template id' }, { status: 400 });
  }

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('saved_templates')
      .delete()
      .eq('user_id', userId)
      .eq('template_id', template_id)
      .select('template_id');

    if (error) {
      console.error('[/api/saved-templates/:id DELETE] supabase delete failed:', error);
      return NextResponse.json({ error: 'Could not unsave template' }, { status: 500 });
    }
    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[/api/saved-templates/:id DELETE] unexpected:', err);
    return NextResponse.json({ error: 'Could not unsave template' }, { status: 500 });
  }
}
