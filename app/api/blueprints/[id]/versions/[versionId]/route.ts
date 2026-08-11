/**
 * PATCH /api/blueprints/:id/versions/:versionId
 *   Body: `{ name: string | null }`
 *   Renames one version. `name: null` reverts to the default "<Date>, <Time>"
 *   format computed on the client. Versions can be renamed independently of
 *   the parent blueprint — the parent's `title` is unaffected.
 *
 * POST /api/blueprints/:id/versions/:versionId/promote
 *   No body. Marks the named version as the current one — mirrors that
 *   version's snapshot into the parent row's top-level columns (so list
 *   queries stay fast) and bumps `current_version_index`.
 */

import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';
import type { BlueprintVersion } from '@/lib/types';

type Params = { params: Promise<{ id: string; versionId: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

interface BlueprintVersionsRow {
  versions: BlueprintVersion[] | null;
  current_version_index: number | null;
}

const MAX_NAME_LENGTH = 200;

export async function PATCH(req: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  const { id, versionId } = await params;
  if (!isUuid(id) || !isUuid(versionId)) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const b = (body ?? {}) as { name?: unknown };

  // `null` is an explicit "revert to default name". Anything else must be a
  // non-empty string (after trim) so we don't store padding-only names.
  let nextName: string | null;
  if (b.name === null) {
    nextName = null;
  } else if (typeof b.name === 'string') {
    const trimmed = b.name.trim();
    if (trimmed.length === 0) {
      return NextResponse.json({ error: 'Name cannot be empty' }, { status: 400 });
    }
    nextName = trimmed.slice(0, MAX_NAME_LENGTH);
  } else {
    return NextResponse.json({ error: 'name must be a string or null' }, { status: 400 });
  }

  try {
    const supabase = getServiceSupabase();
    const { data: row, error: selectErr } = await supabase
      .from('blueprints')
      .select('versions, current_version_index')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle<BlueprintVersionsRow>();

    if (selectErr) {
      console.error('[/api/.../versions/:versionId PATCH] select failed:', selectErr);
      Sentry.captureException(selectErr, {
        tags: { route: 'versions', method: 'PATCH', phase: 'supabase-select' },
        extra: { blueprintId: id, versionId },
      });
      return NextResponse.json({ error: 'Rename failed' }, { status: 500 });
    }
    if (!row) return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });

    const versions = row.versions ?? [];
    const idx = versions.findIndex((v) => v.id === versionId);
    if (idx === -1) return NextResponse.json({ error: 'Version not found' }, { status: 404 });

    const nextVersions = versions.map((v, i) => (i === idx ? { ...v, name: nextName } : v));

    const { error: updateErr } = await supabase
      .from('blueprints')
      .update({ versions: nextVersions, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);

    if (updateErr) {
      console.error('[/api/.../versions/:versionId PATCH] update failed:', updateErr);
      Sentry.captureException(updateErr, {
        tags: { route: 'versions', method: 'PATCH', phase: 'supabase-update' },
        extra: { blueprintId: id, versionId },
      });
      return NextResponse.json({ error: 'Rename failed' }, { status: 500 });
    }
    // Phase 8.4 — success breadcrumb mirrors the n8n + DB schema routes.
    Sentry.addBreadcrumb({
      category: 'version.mutation',
      level: 'info',
      message: 'version renamed',
      data: { blueprintId: id, versionId, hasName: nextName !== null },
    });
    return NextResponse.json({ ok: true, name: nextName });
  } catch (err) {
    console.error('[/api/.../versions/:versionId PATCH] unexpected:', err);
    Sentry.captureException(err, {
      tags: { route: 'versions', method: 'PATCH', phase: 'unexpected' },
      extra: { blueprintId: id, versionId },
    });
    return NextResponse.json({ error: 'Rename failed' }, { status: 500 });
  }
}
