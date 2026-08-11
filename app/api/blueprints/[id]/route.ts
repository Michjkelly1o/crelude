/**
 * PATCH  /api/blueprints/:id — rename or toggle starred (`{ title?, is_starred? }`).
 * DELETE /api/blueprints/:id — permanently remove one blueprint.
 *
 * Both routes require a Clerk session and only touch rows where `user_id = clerk userId`.
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';

type Params = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

export async function PATCH(req: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid blueprint id' }, { status: 400 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const b = (body ?? {}) as {
    title?: unknown;
    is_starred?: unknown;
    /** Phase 8.3 — opt-in optimistic-lock. Clients that read mutation_version may pass it back. */
    expected_mutation_version?: unknown;
  };

  const updates: { title?: string; is_starred?: boolean; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };
  if (typeof b.title === 'string' && b.title.trim().length > 0) {
    updates.title = b.title.trim().slice(0, 500);
  }
  if (typeof b.is_starred === 'boolean') {
    updates.is_starred = b.is_starred;
  }
  if (updates.title === undefined && updates.is_starred === undefined) {
    return NextResponse.json({ error: 'No updatable fields provided' }, { status: 400 });
  }

  const expectedMutationVersion =
    typeof b.expected_mutation_version === 'number' && Number.isFinite(b.expected_mutation_version)
      ? b.expected_mutation_version
      : null;

  try {
    const supabase = getServiceSupabase();
    // Phase 8.3 — when the client passed `expected_mutation_version`, add
    // it to the UPDATE filter. The Postgres BEFORE-UPDATE trigger then
    // bumps the value to expected+1 atomically; a stale write produces
    // zero rows (because mutation_version didn't match) and the route
    // returns 409. When the client did NOT pass a version, the update
    // runs unconditionally — same behavior as pre-Phase-8.3.
    let query = supabase
      .from('blueprints')
      .update(updates)
      .eq('id', id)
      .eq('user_id', userId);
    if (expectedMutationVersion !== null) {
      query = query.eq('mutation_version', expectedMutationVersion);
    }
    const { data, error } = await query.select('id, mutation_version');
    if (error) {
      console.error('[/api/blueprints/:id PATCH] supabase update failed:', error);
      // Phase 8.4 — surface Supabase mutation errors to Sentry so a
      // spike in failed renames / star-toggles is visible.
      Sentry.captureException(error, {
        tags: { route: 'blueprints', method: 'PATCH', phase: 'supabase-update' },
        extra: { blueprintId: id, fields: Object.keys(updates) },
      });
      return NextResponse.json({ error: 'Update failed' }, { status: 500 });
    }
    // 0 rows = id doesn't exist, isn't this user's, OR the version gate
    // matched nothing. When the client passed expected_mutation_version
    // and zero rows came back, the most likely cause is a stale tab —
    // surface 409 so the UI can prompt a refetch instead of showing
    // a misleading "not found" error.
    if (!data || data.length === 0) {
      if (expectedMutationVersion !== null) {
        // Quick existence check to distinguish 404 from 409.
        const { data: exists } = await supabase
          .from('blueprints')
          .select('id')
          .eq('id', id)
          .eq('user_id', userId)
          .limit(1);
        if (exists && exists.length > 0) {
          return NextResponse.json(
            {
              error:
                'Blueprint was modified in another tab. Refresh and try again.',
              code: 'STALE_MUTATION_VERSION',
            },
            { status: 409 },
          );
        }
      }
      return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });
    }
    // Success breadcrumb — gives post-incident context for downstream
    // events ("the rename happened ~120ms before the 500"). Includes
    // the new mutation_version so the client can stash it for the next
    // optimistic write without a refetch.
    const nextVersion = data[0]?.mutation_version ?? null;
    Sentry.addBreadcrumb({
      category: 'blueprint.mutation',
      level: 'info',
      message: 'blueprint patched',
      data: {
        blueprintId: id,
        fields: Object.keys(updates).filter((k) => k !== 'updated_at'),
        mutationVersion: nextVersion,
      },
    });
    return NextResponse.json({ ok: true, mutation_version: nextVersion });
  } catch (err) {
    console.error('[/api/blueprints/:id PATCH] unexpected:', err);
    Sentry.captureException(err, {
      tags: { route: 'blueprints', method: 'PATCH', phase: 'unexpected' },
      extra: { blueprintId: id },
    });
    return NextResponse.json({ error: 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid blueprint id' }, { status: 400 });

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('blueprints')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id');
    if (error) {
      console.error('[/api/blueprints/:id DELETE] supabase delete failed:', error);
      Sentry.captureException(error, {
        tags: { route: 'blueprints', method: 'DELETE', phase: 'supabase-delete' },
        extra: { blueprintId: id },
      });
      return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
    }
    // 0 rows = id doesn't exist or isn't this user's — don't report fake success.
    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });
    }
    Sentry.addBreadcrumb({
      category: 'blueprint.mutation',
      level: 'info',
      message: 'blueprint deleted',
      data: { blueprintId: id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[/api/blueprints/:id DELETE] unexpected:', err);
    Sentry.captureException(err, {
      tags: { route: 'blueprints', method: 'DELETE', phase: 'unexpected' },
      extra: { blueprintId: id },
    });
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
  }
}
