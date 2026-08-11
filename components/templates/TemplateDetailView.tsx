'use client';

/**
 * Read-only template viewer.
 * Reuses the exact same shell as the home result view (AppSidebar +
 * MobileSidebar + ResultTabs) so the UX is identical — only the actions
 * change (Edit & Regenerate → Save Template; Pin / Rename / Delete suppressed).
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileSidebar } from '@/components/layout/MobileSidebar';
import { ResultTabs } from '@/components/ResultTabs';
import { SignInPromptModal } from '@/components/ui/sign-in-prompt-modal';
import { useBlueprints } from '@/lib/hooks/useBlueprints';
import { useSavedTemplates } from '@/lib/hooks/useSavedTemplates';
import type { Template } from '@/lib/templates/types';
import type { Blueprint } from '@/lib/types';
import type { CachedAlternative } from '@/lib/architecture-decisions/schemas';
import { HOME_DEEP_LINK_HINT_KEY } from '@/lib/deep-link';
import { resolveAllSchemaCapabilities } from '@/lib/catalog/database-schema-capabilities';

interface TemplateDetailViewProps {
  template: Template;
  // Pre-assembled in the Server Component (`app/templates/[id]/page.tsx`)
  // so this Client Component never has to import the server-only pipeline
  // (`@/lib/templates/lookup` → `assemble-markdown` → `lookup-server` →
  // `data.ts` with `import 'server-only'`).
  blueprint: Blueprint;
  /**
   * "Why this, not that?" alternatives, computed server-side from the
   * catalog (`buildTemplateArchDecisions`). Keyed by tool id. Enables the
   * ADR side panel when a user clicks a tool in the workflow diagram.
   * Must be computed in the Server Component because the deterministic
   * filter is `server-only`. Falls back to any hand-authored
   * `template.body.architecture_decisions` if that ever ships.
   */
  archDecisions?: Record<string, CachedAlternative[]>;
}

export function TemplateDetailView({ template, blueprint, archDecisions }: TemplateDetailViewProps) {
  const router = useRouter();
  const { user, isLoaded: isUserLoaded } = useUser();
  const { blueprints, star, rename, remove } = useBlueprints();
  const { isSaved, toggle } = useSavedTemplates();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  /**
   * Anonymous-user sign-in prompt for the bookmark button
   * (audit 2026-07-01, ChatGPT-style browse). The template detail view
   * is publicly viewable, but the "Save this template" bookmark writes
   * to `/api/saved-templates` which requires auth. Same intercept
   * pattern as the /templates gallery page.
   */
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const guardedToggleSave = () => {
    if (isUserLoaded && !user) {
      setSignInPromptOpen(true);
      return;
    }
    toggle(template.template_id);
  };

  const goHome = () => router.push('/');
  const goTemplates = () => router.push('/templates');
  /**
   * Sidebar blueprint click → deep-link to home. Same handoff as the gallery
   * page: stash the full blueprint in sessionStorage so the home page can
   * paint the result view on its first render without waiting for a fetch.
   */
  const openBlueprint = (b: Blueprint) => {
    try {
      sessionStorage.setItem(HOME_DEEP_LINK_HINT_KEY, JSON.stringify(b));
    } catch {
      /* sessionStorage unavailable — fall back to URL-only */
    }
    router.push(`/?b=${encodeURIComponent(b.id)}`);
  };

  return (
    // Mirror EXACTLY the home page result-view layout (app/page.tsx):
    // overlay sidebar + absolute inset-0 content. Otherwise a template
    // detail and a generated blueprint detail render with different chrome
    // even though the inner ResultTabs is identical.
    // `id="main-content"` is the skip-link target — see app/layout.tsx.
    <main id="main-content" tabIndex={-1} className="relative h-svh w-full overflow-hidden">
      {/* Desktop sidebar — floating overlay so the canvas underneath stays
          edge-to-edge, matching the home result view + /templates. */}
      <div className="hidden lg:block absolute top-3 left-3 bottom-3 z-20">
        <AppSidebar
          blueprints={blueprints}
          pendingGeneration={null}
          currentBlueprintId={undefined}
          isHome={false}
          activeRoute="templates"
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
        activeRoute="templates"
        onSelect={openBlueprint}
        onStar={star}
        onRename={rename}
        onDelete={remove}
        onNewBlueprint={goHome}
        onOpenTemplates={goTemplates}
      />

      <div className="absolute inset-0 flex flex-col overflow-hidden">
        <ResultTabs
          blueprint={blueprint}
          onEditRegenerate={() => {}}
          onStar={() => {}}
          onRename={() => {}}
          onDelete={() => {}}
          onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          isMobileMenuOpen={mobileSidebarOpen}
          readOnly
          saveTemplate={{
            isSaved: isSaved(template.template_id),
            onToggle: guardedToggleSave,
          }}
          inlineDatabaseSchemas={
            // Templates ship a single schema per body (one DB per template
            // today). Lift it into the keyed shape ResultTabs expects —
            // matches the L2 cache structure for first-class symmetry.
            template.body.database_schema
              ? {
                  [resolveAllSchemaCapabilities(template.meta.canonical_stack)[0]?.toolId ?? '']:
                    template.body.database_schema,
                }
              : undefined
          }
          // Hand-authored n8n scaffolds, keyed by primary node id. Already
          // matches the L2 cache column shape, so no re-keying needed.
          // None of the 3 seed templates use n8n today; this is wired up
          // ready for future template authors.
          inlineN8nScaffolds={template.body.n8n_scaffolds}
          // Schema v3.0 — pre-frozen AI Prompts pack + Alternative-tools
          // entries. Both optional; templates without them keep the
          // respective UI affordances suppressed (same UX as pre-3.0).
          // When present, the cache hooks hydrate L1 on mount and the
          // modal / side-panel render instantly without an LLM call.
          inlineAiPromptPack={template.body.ai_prompts}
          inlineArchDecisions={archDecisions ?? template.body.architecture_decisions}
        />
      </div>

      {/* Anonymous sign-in prompt for the bookmark button. See
          `guardedToggleSave` above for the intercept point. */}
      <SignInPromptModal
        open={signInPromptOpen}
        onClose={() => setSignInPromptOpen(false)}
        action="save this template"
      />
    </main>
  );
}
