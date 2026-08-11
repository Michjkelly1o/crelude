/**
 * GET /api/blueprints — list every blueprint owned by the signed-in Clerk user.
 * Returns `{ blueprints: Blueprint[] }`.
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';
import type { Blueprint, HeroMetrics, WorkflowGraph } from '@/lib/types';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';

interface BlueprintRow {
  id: string;
  user_id: string;
  title: string;
  input_text: string;
  comfort_level: string;
  primary_goal: string;
  text_result: string;
  hero_metrics: HeroMetrics | null;
  architect_advisory: string | null;
  workflow_json: WorkflowGraph | null;
  is_starred: boolean | null;
  is_valid: boolean | null;
  rejection_message: string | null;
  /** NULL for blueprints persisted BEFORE the DB schema feature shipped → treat as false. */
  requires_database: boolean | null;
  /** Frozen stack from generation time; NULL for legacy rows → hydrate as []. */
  canonical_stack: CanonicalStackEntry[] | null;
  /** 0-based index into versions[] that matches the top-level snapshot. */
  current_version_index: number | null;
  /** Phase 8.3 — optimistic-lock counter bumped by the DB trigger on each mutation. */
  mutation_version: number | null;
  /**
   * Public-share fields (audit 2026-07-01, Phase 3). NULL / false for
   * private blueprints. The `/shared-blueprints` page (accessed via the
   * profile dropdown) filters the list surfaced by this endpoint to
   * `is_public && share_slug`, so both columns MUST come through in
   * the projection — otherwise the shared-links dashboard shows an
   * empty state even when the user has active shares.
   */
  is_public: boolean | null;
  share_slug: string | null;
  share_created_at: string | null;
  created_at: string;
  updated_at: string;
}

function rowToBlueprint(row: BlueprintRow): Blueprint {
  return {
    id: row.id,
    session_id: row.user_id, // legacy field on the Blueprint type
    title: row.title,
    input_text: row.input_text,
    comfort_level: row.comfort_level,
    primary_goal: row.primary_goal,
    text_result: row.text_result,
    hero_metrics: row.hero_metrics ?? null,
    architect_advisory: row.architect_advisory ?? null,
    workflow_json: row.workflow_json ?? { nodes: [], edges: [] },
    is_starred: Boolean(row.is_starred),
    is_valid: row.is_valid ?? true,
    rejection_message: row.rejection_message ?? null,
    requires_database: row.requires_database ?? false,
    canonical_stack: row.canonical_stack ?? [],
    // Legacy rows (pre-versioning) have NULL — default to 0 so the UI
    // treats them as single-version blueprints. The version history panel
    // still works: it always shows at least one entry (the current state).
    current_version_index: row.current_version_index ?? 0,
    // Legacy rows (pre-Phase-8.3) return null; default to 0 so the next
    // mutation can read it. The DB trigger will bump from there.
    mutation_version: row.mutation_version ?? 0,
    // Public-share fields — legacy rows (pre-Phase-3 migration) return
    // NULL; treat as "private" (is_public: false) so the /shared-
    // blueprints filter doesn't spuriously surface unshared items.
    is_public: row.is_public ?? false,
    share_slug: row.share_slug,
    share_created_at: row.share_created_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }
  Sentry.setUser({ id: userId });

  try {
    const supabase = getServiceSupabase();
    // List query intentionally EXCLUDES `versions` and `database_schema_cache`
    // — they can be ~50KB each per blueprint and aren't needed by the sidebar.
    // The version history panel + DB schema modal fetch them lazily on demand.
    //
    // PostgREST doesn't support computed-column aliases at the select level,
    // so we don't surface a `versions_count` here — the version panel learns
    // the count from the full archive when it opens. `current_version_index`
    // is a plain int column so its egress cost is zero.
    const { data, error } = await supabase
      .from('blueprints')
      .select(
        `id, user_id, title, input_text, comfort_level, primary_goal, text_result,
         hero_metrics, architect_advisory, workflow_json, is_starred, is_valid,
         rejection_message, requires_database, canonical_stack,
         current_version_index, mutation_version,
         is_public, share_slug, share_created_at,
         created_at, updated_at`
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[/api/blueprints] supabase select failed:', error);
      return NextResponse.json({ error: 'Failed to load blueprints.' }, { status: 500 });
    }

    const rows = (data ?? []) as BlueprintRow[];
    return NextResponse.json({ blueprints: rows.map(rowToBlueprint) });
  } catch (err) {
    console.error('[/api/blueprints] unexpected error:', err);
    return NextResponse.json({ error: 'Failed to load blueprints.' }, { status: 500 });
  }
}
