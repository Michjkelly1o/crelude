'use client';

/**
 * /shared-blueprints — the signed-in user's active public share links.
 *
 * Lists every blueprint the user has toggled `is_public` on and offers
 * two per-row actions: **Copy link** (to clipboard) and **Revoke share**
 * (turns off the public URL). Reached via the profile dropdown →
 * "Shared blueprints".
 *
 * Data flow:
 *   - Reads from `useBlueprints()` — the same cache the sidebar reads —
 *     then filters client-side to rows where `is_public && share_slug`.
 *     No new endpoint required.
 *   - Revoke calls `POST /api/blueprints/[id]/share` with `{enabled:false}`,
 *     the same route ShareBlueprintModal uses to toggle. On success we
 *     `refresh()` so the row falls out of the filtered list.
 *
 * Layout mirrors the templates gallery (AppSidebar + main content). The
 * per-row treatment reuses `FeaturedIcon` for the leading tile so this
 * page reads as part of the same design system as the AI Prompts + n8n
 * modals + the templates cards.
 */

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Menu, Share2, FileText, Copy, Check, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileSidebar } from '@/components/layout/MobileSidebar';
import { Button, buttonVariants, buttonInnerVariants } from '@/components/ui/button';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { ModalShell } from '@/components/ui/modal-shell';
import { actionToast } from '@/components/ui/alert-banner';
import { useBlueprints } from '@/lib/hooks/useBlueprints';
import { HOME_DEEP_LINK_HINT_KEY } from '@/lib/deep-link';
import * as Sentry from '@sentry/nextjs';
import type { Blueprint } from '@/lib/types';

interface SharedRow {
  blueprint: Blueprint;
  slug: string;
  url: string;
}

export default function SharedBlueprintsPage() {
  const router = useRouter();
  const { blueprints, isLoading, star, rename, remove, refresh } = useBlueprints();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  /**
   * Delete-confirmation modal state. Kept at page-level so a click on
   * the row's trash button only opens the modal for THAT row — the
   * `pendingDelete` payload carries the blueprint id + title so the
   * modal can name what's being revoked (spec: never destructive-
   * confirm on an anonymous "this item").
   */
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  /**
   * Client-side filter of the same list `useBlueprints` maintains for
   * the sidebar. Sorted newest-share-first so a link the user just
   * created is on top. `useMemo` so the map doesn't rebuild on every
   * unrelated re-render (copy toast, mobile drawer toggle).
   */
  const sharedRows: SharedRow[] = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    return blueprints
      .filter((b): b is Blueprint & { share_slug: string } =>
        Boolean(b.is_public && b.share_slug),
      )
      .map((b) => ({
        blueprint: b,
        slug: b.share_slug,
        url: `${origin}/shared/${b.share_slug}`,
      }))
      .sort((a, b) => {
        // Newest share first. Falls back to updated_at when share_created_at
        // is undefined (legacy rows before Phase 3 migration).
        const at = a.blueprint.share_created_at ?? a.blueprint.updated_at;
        const bt = b.blueprint.share_created_at ?? b.blueprint.updated_at;
        return new Date(bt).getTime() - new Date(at).getTime();
      });
  }, [blueprints]);

  const goHome = () => router.push('/');
  const goTemplates = () => router.push('/templates');

  /**
   * Sidebar row-click deep-link handoff (mirrors the templates page).
   * Stashes the blueprint in sessionStorage so the home view paints the
   * result tab on its first render without waiting for a fetch.
   */
  const openBlueprint = (b: Blueprint) => {
    try {
      sessionStorage.setItem(HOME_DEEP_LINK_HINT_KEY, JSON.stringify(b));
    } catch {
      /* sessionStorage unavailable — home page will re-fetch */
    }
    router.push(`/?b=${encodeURIComponent(b.id)}`);
  };

  const handleCopy = async (row: SharedRow) => {
    try {
      await navigator.clipboard.writeText(row.url);
      setCopiedId(row.blueprint.id);
      // 1.6s matches ShareBlueprintModal's "Copied" affordance so the
      // pattern is consistent across the two surfaces.
      setTimeout(() => setCopiedId((v) => (v === row.blueprint.id ? null : v)), 1600);
    } catch {
      actionToast.message('Press Cmd/Ctrl-C to copy the link.');
    }
  };

  const handleRevoke = async () => {
    if (!pendingDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/blueprints/${pendingDelete.id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
      // Audit hardening M-2: session expired mid-revoke → route to
      // sign-in with a redirect_url back to this page so post-signin
      // the user can retry the revoke. Better than a "HTTP 401"
      // error toast which reads as a broken app.
      if (res.status === 401) {
        setPendingDelete(null);
        router.push(
          `/sign-in?redirect_url=${encodeURIComponent('/shared-blueprints')}`,
        );
        return;
      }
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? `HTTP ${res.status}`);
      }
      // Refresh so the newly-private row drops out of `sharedRows`.
      await refresh();
      actionToast.success('Share link revoked', {
        description: 'The public URL is no longer active.',
      });
      setPendingDelete(null);
    } catch (err) {
      Sentry.captureException(err);
      const msg = err instanceof Error ? err.message : 'Failed to revoke share';
      actionToast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <main id="main-content" tabIndex={-1} className="relative h-svh w-full overflow-hidden">
      <div className="hidden lg:block absolute top-3 left-3 bottom-3 z-20">
        <AppSidebar
          blueprints={blueprints}
          pendingGeneration={null}
          currentBlueprintId={undefined}
          isHome={false}
          activeRoute="home"
          onSelect={openBlueprint}
          onStar={star}
          onRename={rename}
          onDelete={remove}
          onNewBlueprint={goHome}
          onOpenTemplates={goTemplates}
        />
      </div>

      <MobileSidebar
        open={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        blueprints={blueprints}
        pendingGeneration={null}
        currentBlueprintId={undefined}
        activeRoute="home"
        onSelect={openBlueprint}
        onStar={star}
        onRename={rename}
        onDelete={remove}
        onNewBlueprint={goHome}
        onOpenTemplates={goTemplates}
      />

      {/* Mobile hamburger */}
      <div className="absolute top-4 left-4 z-30 lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setMobileSidebarOpen(true)}
          className={cn(buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}
        >
          <span
            className={cn(
              buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }),
            )}
          >
            <Menu className="size-4" />
          </span>
        </button>
      </div>

      <div className="absolute inset-0 flex flex-col overflow-y-auto lg:pl-20">
        <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-6 sm:py-14 lg:px-8">
          {/* Header */}
          <div className="mb-8 flex items-start gap-4">
            <FeaturedIcon icon={Share2} type="md" />
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-semibold text-foreground">Shared blueprints</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Copy or revoke the public links to your blueprints.
              </p>
            </div>
          </div>

          {/* Body — loading, empty, or list */}
          {isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-[76px] w-full animate-pulse rounded-[16px] border border-border bg-secondary/40"
                />
              ))}
            </div>
          ) : sharedRows.length === 0 ? (
            // Empty state
            <div className="rounded-[16px] border border-dashed border-border bg-secondary/20 p-8 text-center">
              <div className="mx-auto mb-4 w-fit">
                <FeaturedIcon icon={Share2} type="lg" />
              </div>
              <h2 className="text-base font-semibold text-foreground">No shared blueprints yet</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Open a blueprint from your Recents and click <span className="font-medium text-foreground">Share</span> to create a public link. It will show up here.
              </p>
              <div className="mt-5">
                <Button hierarchy="Primary" size="sm" onClick={goHome}>
                  Go to home
                </Button>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {sharedRows.map((row) => {
                const isCopied = copiedId === row.blueprint.id;
                return (
                  <li
                    key={row.blueprint.id}
                    className="flex flex-col gap-3 rounded-[16px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5"
                  >
                    {/* Leading icon */}
                    <FeaturedIcon icon={FileText} type="sm" />
                    {/* Title + URL. URL rendered as a readonly <input> so the
                        Cmd/Ctrl-C fallback path (used when navigator.clipboard
                        is unavailable — old Safari, some corporate browsers)
                        actually has a selectable field. Auto-selects on focus
                        so a single tap into the field puts the URL on the
                        clipboard via keyboard. */}
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openBlueprint(row.blueprint)}
                        className="block w-full truncate text-left text-sm font-medium text-foreground hover:underline"
                        title={row.blueprint.title}
                      >
                        {row.blueprint.title}
                      </button>
                      <input
                        type="text"
                        readOnly
                        value={row.url}
                        onFocus={(e) => e.currentTarget.select()}
                        title={row.url}
                        aria-label={`Public URL for ${row.blueprint.title}`}
                        className="mt-0.5 w-full truncate bg-transparent text-xs text-muted-foreground focus:outline-none focus:text-foreground"
                      />
                    </div>
                    {/* Actions — stacked on mobile, inline on desktop */}
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        hierarchy="Secondary gray"
                        size="sm"
                        onClick={() => handleCopy(row)}
                        aria-label={isCopied ? 'Copied' : 'Copy share link'}
                      >
                        {isCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        {isCopied ? 'Copied' : 'Copy link'}
                      </Button>
                      <Button
                        hierarchy="Secondary gray"
                        size="sm"
                        destructive
                        onClick={() =>
                          setPendingDelete({
                            id: row.blueprint.id,
                            title: row.blueprint.title,
                          })
                        }
                        aria-label="Revoke share link"
                      >
                        <Trash2 className="size-3.5" />
                        Revoke
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Revoke confirmation. Reuses ModalShell for consistency with
          the other destructive confirms in the app (delete blueprint,
          delete account). Naming: "revoke", not "delete" — the blueprint
          itself stays intact; only the public URL disappears. */}
      <ModalShell
        open={!!pendingDelete}
        onClose={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
        icon={Trash2}
        title="Revoke share link?"
        description={
          pendingDelete
            ? `The public URL for "${pendingDelete.title}" will stop working immediately — anyone with the link will see a 404. If you re-share later, the same URL becomes active again.`
            : ''
        }
        confirmLabel={isDeleting ? 'Revoking…' : 'Revoke link'}
        variant="destructive"
        confirmDisabled={isDeleting}
        onConfirm={handleRevoke}
      />
    </main>
  );
}
