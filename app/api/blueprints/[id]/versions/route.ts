/**
 * GET /api/blueprints/:id/versions
 * Returns the full version archive for one blueprint plus the index of the
 * current version. Egress-conscious: only fetched when the user explicitly
 * opens the Version History panel, NEVER on sidebar list mount.
 *
 * Response shape:
 *   {
 *     versions: BlueprintVersion[];
 *     current_version_index: number;
 *   }
 */

import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';
import type { BlueprintVersion } from '@/lib/types';

type Params = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

interface BlueprintVersionsRow {
  versions: BlueprintVersion[] | null;
  current_version_index: number | null;
}

export async function GET(_req: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid blueprint id' }, { status: 400 });

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('blueprints')
      .select('versions, current_version_index')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle<BlueprintVersionsRow>();

    if (error) {
      console.error('[/api/blueprints/:id/versions GET] supabase select failed:', error);
      return NextResponse.json({ error: 'Failed to load versions' }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });
    }

    return NextResponse.json({
      versions: data.versions ?? [],
      current_version_index: data.current_version_index ?? 0,
    });
  } catch (err) {
    console.error('[/api/blueprints/:id/versions GET] unexpected:', err);
    return NextResponse.json({ error: 'Failed to load versions' }, { status: 500 });
  }
}
