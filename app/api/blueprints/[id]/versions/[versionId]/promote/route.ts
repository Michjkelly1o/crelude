/**
 * POST /api/blueprints/:id/versions/:versionId/promote
 *
 * Marks the named version as the current one. To keep list queries fast we
 * also mirror that version's snapshot into the parent row's top-level
 * columns — that way `/api/blueprints` (list) doesn't have to traverse the
 * JSONB versions array on every request.
 *
 * No new version is created. The user is effectively "rolling back to a
 * past snapshot": the prior current version stays in the archive, just no
 * longer pointed at by `current_version_index`.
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
  mutation_version: number | null;
}

interface PromoteRequestBody {
  /**
   * Audit § 1.1 — opt-in optimistic-lock. Clients that read
   * `mutation_version` from a prior GET / PATCH can pass it back here.
   * When present, the UPDATE filter on `mutation_version` ensures two
   * concurrent promotes (two tabs) can't silently overwrite each other.
   * Mirrors the pattern already used by `PATCH /api/blueprints/:id`.
   */
  expected_mutation_version?: unknown;
}

export async function POST(req: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  Sentry.setUser({ id: userId });

  const { id, versionId } = await params;
  if (!isUuid(id) || !isUuid(versionId)) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  // Parse optional body. Body-less calls keep the legacy unconditional
  // behavior so existing clients don't regress; clients that opt in get
  // race protection.
  let body: PromoteRequestBody = {};
  try {
    const raw = await req.text();
    if (raw.trim().length > 0) body = JSON.parse(raw) as PromoteRequestBody;
  } catch {
    // Malformed body is non-fatal — proceed with no mutation_version gate.
  }
  const expectedMutationVersion =
    typeof body.expected_mutation_version === 'number' &&
    Number.isFinite(body.expected_mutation_version)
      ? body.expected_mutation_version
      : null;

  try {
    const supabase = getServiceSupabase();
    const { data: row, error: selectErr } = await supabase
      .from('blueprints')
      .select('versions, current_version_index, mutation_version')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle<BlueprintVersionsRow>();

    if (selectErr) {
      console.error('[/api/.../promote] select failed:', selectErr);
      Sentry.captureException(selectErr, {
        tags: { route: 'versions.promote', phase: 'supabase-select' },
        extra: { blueprintId: id, versionId },
      });
      return NextResponse.json({ error: 'Promote failed' }, { status: 500 });
    }
    if (!row) return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });

    const versions = row.versions ?? [];
    const idx = versions.findIndex((v) => v.id === versionId);
    if (idx === -1) return NextResponse.json({ error: 'Version not found' }, { status: 404 });

    const target = versions[idx];

    // Audit § 1.1 — the UPDATE filter on `mutation_version` is the
    // optimistic-concurrency gate. The Postgres BEFORE-UPDATE trigger
    // bumps that value atomically on every write; a racing tab whose
    // version is now stale produces zero rows here and we surface 409
    // so the client refetches before deciding what to promote.
    let updateQuery = supabase
      .from('blueprints')
      .update({
        // Mirror the target version's snapshot into top-level columns. List
        // queries read top-level only; they'll naturally pick up the new
        // "current" without traversing JSONB.
        input_text: target.input_text,
        text_result: target.text_result,
        hero_metrics: target.hero_metrics,
        architect_advisory: target.architect_advisory,
        workflow_json: target.workflow_json,
        is_valid: target.is_valid,
        rejection_message: target.rejection_message,
        requires_database: target.requires_database,
        canonical_stack: target.canonical_stack,
        database_schema_cache: target.database_schema_cache,
        // Mirror the per-primary n8n scaffold cache too. Legacy versions
        // (persisted before the n8n feature shipped) won't have this field —
        // null is treated by the route handler as "no cache yet".
        n8n_workflows_cache: target.n8n_workflows_cache ?? null,
        current_version_index: idx,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', userId);
    if (expectedMutationVersion !== null) {
      updateQuery = updateQuery.eq('mutation_version', expectedMutationVersion);
    }
    const { data: updated, error: updateErr } = await updateQuery.select('id, mutation_version');

    if (updateErr) {
      console.error('[/api/.../promote] update failed:', updateErr);
      Sentry.captureException(updateErr, {
        tags: { route: 'versions.promote', phase: 'supabase-update' },
        extra: { blueprintId: id, versionId, promotedIndex: idx },
      });
      return NextResponse.json({ error: 'Promote failed' }, { status: 500 });
    }

    // 0 rows = the version gate matched nothing. Distinguish race-lost
    // from row-gone with a quick existence check so the client knows
    // whether to refetch + retry (409) or give up (404).
    if (!updated || updated.length === 0) {
      if (expectedMutationVersion !== null) {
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
                'Another tab promoted a different version. Refresh and try again.',
              code: 'PROMOTE_RACE_LOST',
            },
            { status: 409 },
          );
        }
      }
      return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });
    }

    // Phase 8.4 — promote is a load-bearing mutation (mirrors a version
    // into top-level). Breadcrumb captures the new current index so a
    // downstream "wrong version showing" report has the timeline context.
    const nextMutationVersion = updated[0]?.mutation_version ?? null;
    Sentry.addBreadcrumb({
      category: 'version.mutation',
      level: 'info',
      message: 'version promoted',
      data: {
        blueprintId: id,
        versionId,
        newCurrentIndex: idx,
        mutationVersion: nextMutationVersion,
      },
    });
    return NextResponse.json({
      ok: true,
      current_version_index: idx,
      mutation_version: nextMutationVersion,
    });
  } catch (err) {
    console.error('[/api/.../promote] unexpected:', err);
    Sentry.captureException(err, {
      tags: { route: 'versions.promote', phase: 'unexpected' },
      extra: { blueprintId: id, versionId },
    });
    return NextResponse.json({ error: 'Promote failed' }, { status: 500 });
  }
}
