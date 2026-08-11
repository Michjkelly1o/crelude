'use client';

/**
 * Public read-only viewer for a shared blueprint (audit 2026-07-01).
 *
 * Rendered at `/shared/{slug}` after the Server Component fetches the
 * blueprint from Supabase. Reuses the same `AppSidebar` + `ResultTabs`
 * shell as the home + template detail views so the layout is
 * identical — only the header actions change:
 *
 *   - Edit & Regenerate, Pin, Rename, Delete   → hidden (readOnly)
 *   - Save Template (bookmark)                 → hidden (this is a
 *                                                shared blueprint, not
 *                                                a template)
 *   - Duplicate this blueprint                 → shown; opens a
 *                                                sign-in prompt for
 *                                                anonymous visitors,
 *                                                calls POST
 *                                                /api/blueprints/duplicate
 *                                                for signed-in ones and
 *                                                routes them to the copy
 *
 * The sidebar's Recents list surfaces the CALLER's own blueprints — for
 * anonymous visitors that's an empty state (already handled by
 * `useBlueprints`), which reads as "sign in to see your own work" via
 * the SidebarProfile CTA.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileSidebar } from '@/components/layout/MobileSidebar';
import { ResultTabs } from '@/components/ResultTabs';
import { SignInPromptModal } from '@/components/ui/sign-in-prompt-modal';
import { actionToast } from '@/components/ui/alert-banner';
import * as Sentry from '@sentry/nextjs';
import { useBlueprints } from '@/lib/hooks/useBlueprints';
import { HOME_DEEP_LINK_HINT_KEY } from '@/lib/deep-link';
import type { Blueprint } from '@/lib/types';

interface SharedBlueprintViewProps {
  blueprint: Blueprint;
}

export function SharedBlueprintView({ blueprint }: SharedBlueprintViewProps) {
  const router = useRouter();
  const { user, isLoaded: isUserLoaded } = useUser();
  const { blueprints, star, rename, remove } = useBlueprints();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);

  const goHome = () => router.push('/');
  const goTemplates = () => router.push('/templates');
  /**
   * Sidebar row click for the caller's OWN blueprints. Same deep-link
   * handoff as the templates page: stash the blueprint in sessionStorage
   * so the home view paints the result tab on first render without
   * waiting for a fetch. Anonymous visitors never see this UI (their
   * blueprints array is empty).
   */
  const openBlueprint = (b: Blueprint) => {
    try {
      sessionStorage.setItem(HOME_DEEP_LINK_HINT_KEY, JSON.stringify(b));
    } catch {
      /* sessionStorage unavailable — fall back to URL-only */
    }
    router.push(`/?b=${encodeURIComponent(b.id)}`);
  };

  /**
   * Duplicate flow. Two branches:
   *
   *   1. Anonymous — open the sign-in prompt. Post-signin the visitor
   *      lands back on this shared page (via `redirect_url`), can click
   *      Duplicate again, and this branch resolves the signed-in path.
   *
   *   2. Signed-in — POST /api/blueprints/duplicate with the source
   *      slug, receive the fresh row, stash it in sessionStorage as
   *      the home deep-link hint, and navigate to `/?b=<newId>`. The
   *      home view paints the result view on its first render — no
   *      loading skeleton, no home flash.
   */
  const handleDuplicate = async () => {
    if (isUserLoaded && !user) {
      setSignInPromptOpen(true);
      return;
    }
    if (!blueprint.share_slug) {
      // Defensive: the Server Component only renders this view when the
      // row is public + has a slug. This branch is dead in practice but
      // keeps TypeScript happy since `share_slug` is `string | null`.
      actionToast.error('This blueprint has no share slug — cannot duplicate.');
      return;
    }
    setIsDuplicating(true);
    try {
      const res = await fetch('/api/blueprints/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ share_slug: blueprint.share_slug }),
      });
      // Audit hardening M-2: session expired mid-action → route to
      // sign-in with a redirect_url back to the current shared page,
      // so post-signin the user lands here and can click Duplicate
      // again cleanly. Prevents the confusing "HTTP 401" error toast.
      if (res.status === 401) {
        const target =
          typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : `/shared/${blueprint.share_slug}`;
        router.push(`/sign-in?redirect_url=${encodeURIComponent(target)}`);
        return;
      }
      const payload = (await res.json()) as { ok?: boolean; blueprint?: Blueprint; error?: string };
      if (!res.ok || !payload.blueprint) {
        throw new Error(payload.error || 'Duplicate failed');
      }
      const dup = payload.blueprint;
      try {
        sessionStorage.setItem(HOME_DEEP_LINK_HINT_KEY, JSON.stringify(dup));
      } catch {
        /* sessionStorage unavailable — home page will re-fetch */
      }
      actionToast.success('Blueprint duplicated', {
        description: 'The copy has been added to your Recents.',
      });
      router.push(`/?b=${encodeURIComponent(dup.id)}`);
    } catch (err) {
      Sentry.captureException(err);
      const msg = err instanceof Error ? err.message : 'Duplicate failed';
      actionToast.error(msg);
    } finally {
      setIsDuplicating(false);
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

      <div className="absolute inset-0 flex flex-col overflow-hidden lg:pl-20">
        <ResultTabs
          blueprint={blueprint}
          onEditRegenerate={() => {}}
          onStar={() => {}}
          onRename={() => {}}
          onDelete={() => {}}
          onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          isMobileMenuOpen={mobileSidebarOpen}
          readOnly
          duplicateAction={{
            onDuplicate: handleDuplicate,
            isDuplicating,
          }}
        />
      </div>

      <SignInPromptModal
        open={signInPromptOpen}
        onClose={() => setSignInPromptOpen(false)}
        action="duplicate this blueprint"
      />
    </main>
  );
}
