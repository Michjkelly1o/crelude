'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/layout/Logo';
import { SidebarProfile } from '@/components/layout/SidebarProfile';
import { SidebarMenuItem } from '@/components/layout/sidebar/SidebarMenuItem';
import { ScrollArea } from '@/components/ui/scroll-area';
import { buttonVariants, buttonInnerVariants } from '@/components/ui/button';
import { DeleteBlueprintModal } from '@/components/ui/delete-blueprint-modal';
import { RenameBlueprintModal } from '@/components/ui/rename-blueprint-modal';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import type { Blueprint } from '@/lib/types';

interface MobileSidebarProps {
  open: boolean;
  onClose: () => void;
  blueprints: Blueprint[];
  pendingGeneration?: { clientId: string; preview: string } | null;
  currentBlueprintId?: string;
  onSelect: (blueprint: Blueprint) => void;
  onStar: (id: string, isStarred: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNewBlueprint?: () => void;
  /** Which top-level route is active. Drives which sidebar item is highlighted. */
  activeRoute?: 'home' | 'templates';
  /** Fired when the Templates menu item is tapped. */
  onOpenTemplates?: () => void;
}

export function MobileSidebar({
  open,
  onClose,
  blueprints,
  pendingGeneration = null,
  currentBlueprintId,
  onSelect,
  onStar,
  onRename,
  onDelete,
  onNewBlueprint,
  activeRoute = 'home',
  onOpenTemplates,
}: MobileSidebarProps) {
  // Modal state — mirrors AppSidebar exactly
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  // Audit § 2.17 — focus trap + restore. While the drawer is open Tab
  // cycles INSIDE the drawer; on close, focus returns to whatever
  // element opened it (typically the hamburger trigger). Keyboard and
  // screen-reader users no longer lose their place in the document.
  const panelRef = useRef<HTMLElement | null>(null);
  useFocusTrap(panelRef, open);

  // Lock body scroll while drawer is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  function handleSelect(blueprint: Blueprint) {
    onSelect(blueprint);
    onClose();
  }

  function handleNewBlueprint() {
    onNewBlueprint?.();
    onClose();
  }

  function handleOpenTemplates() {
    onOpenTemplates?.();
    onClose();
  }

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            {/* Blurred backdrop */}
            <motion.div
              key="mobile-sidebar-backdrop"
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
              aria-hidden="true"
            />

            {/* Drawer panel */}
            <motion.aside
              key="mobile-sidebar-panel"
              ref={panelRef as React.RefObject<HTMLElement>}
              role="dialog"
              aria-modal="true"
              aria-label="Sidebar navigation"
              className={cn(
                'fixed inset-y-0 left-0 z-50 flex flex-col w-[280px]',
                'bg-card border border-border-subtle',
                'rounded-br-3xl rounded-tr-3xl shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)]',
                'overflow-hidden'
              )}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Header: Logo + X close button */}
              <div className="flex items-center justify-between px-3 pt-4 pb-5 bg-card shrink-0">
                <Logo />
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={onClose}
                  className={cn(
                    buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
                  )}
                >
                  <span
                    className={cn(
                      buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
                    )}
                  >
                    <X className="size-4" />
                  </span>
                </button>
              </div>

              {/* New Blueprint + Templates — tight gap matches Recents density. */}
              <div className="px-3 shrink-0 flex flex-col gap-0.5">
                <SidebarMenuItem
                  type="main-list"
                  active={activeRoute === 'home' && !currentBlueprintId && !pendingGeneration ? 'active' : 'inactive'}
                  label="New Blueprint"
                  isCollapsed={false}
                  onClick={handleNewBlueprint}
                  className="w-full"
                />
                <SidebarMenuItem
                  type="main-list"
                  active={activeRoute === 'templates' ? 'active' : 'inactive'}
                  label="Templates"
                  icon={<Layers className="size-4 text-foreground" />}
                  isCollapsed={false}
                  onClick={handleOpenTemplates}
                  className="w-full"
                />
              </div>

              {/* Recents list */}
              <div className="flex-1 min-h-0 flex flex-col w-full">
                <ScrollArea className="flex-1 min-h-0 w-full">
                  <div className="flex flex-col pt-4 pb-4 px-3">
                    <div className="flex items-center pl-[10px] shrink-0 w-full mb-2">
                      <p className="text-sm font-medium text-muted-foreground tracking-normal leading-4">
                        Recents
                      </p>
                    </div>

                    <div className="flex flex-col gap-0.5 w-full">
                      {pendingGeneration && (
                        <SidebarMenuItem
                          type="secondary-list"
                          active="active"
                          label={<span>Generating...</span>}
                          isCollapsed={false}
                        />
                      )}

                      {blueprints.map((blueprint) => (
                        <SidebarMenuItem
                          key={blueprint.id}
                          type="secondary-list"
                          active={blueprint.id === currentBlueprintId ? 'active' : 'inactive'}
                          label={blueprint.title}
                          isPinned={blueprint.is_starred}
                          isCollapsed={false}
                          onClick={() => handleSelect(blueprint)}
                          onPin={() => onStar(blueprint.id, !blueprint.is_starred)}
                          onRename={() => {
                            // Open rename modal — do NOT close drawer yet
                            setEditingId(blueprint.id);
                            setEditTitle(blueprint.title);
                          }}
                          onDelete={() => {
                            // Open delete modal — do NOT close drawer yet
                            setDeleteId(blueprint.id);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </ScrollArea>
              </div>

              {/* Footer: Profile */}
              <div className="shrink-0 mt-auto bg-card">
                <SidebarProfile isCollapsed={false} />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Modals — rendered outside the drawer so they survive drawer close */}
      <DeleteBlueprintModal
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) onDelete(deleteId);
          setDeleteId(null);
          onClose();
        }}
      />
      <RenameBlueprintModal
        open={!!editingId}
        currentTitle={editTitle}
        onClose={() => setEditingId(null)}
        onConfirm={(newTitle) => {
          if (editingId) onRename(editingId, newTitle);
          setEditingId(null);
          onClose();
        }}
      />
    </>
  );
}

