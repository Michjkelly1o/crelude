'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { DeleteBlueprintModal } from '@/components/ui/delete-blueprint-modal';
import { RenameBlueprintModal } from '@/components/ui/rename-blueprint-modal';
import { cn } from '@/lib/utils';
import type { Blueprint } from '@/lib/types';
import { Logo } from '@/components/layout/Logo';
import { SidebarProfile } from '@/components/layout/SidebarProfile';
import { SidebarCollapsibleIcon } from './sidebar/SidebarCollapsibleIcon';
import { SidebarMenuItem } from './sidebar/SidebarMenuItem';
import { ScrollArea } from '@/components/ui/scroll-area';

const sidebarVariants = {
  open: { width: '280px' },
  closed: { width: '80px' },
};

interface AppSidebarProps {
  blueprints: Blueprint[];
  loading?: boolean;
  pendingGeneration?: { clientId: string; preview: string } | null;
  selectedPending?: boolean;
  onSelectPending?: () => void;
  currentBlueprintId?: string;
  onSelect: (blueprint: Blueprint) => void;
  onStar: (id: string, isStarred: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNewBlueprint?: () => void;
  /** When false, user left the home shell (result, loading, etc.) — drives collapsed “+” tile styling. */
  isHome?: boolean;
}

export function AppSidebar({
  blueprints,
  pendingGeneration = null,
  currentBlueprintId,
  onSelect,
  onStar,
  onRename,
  onDelete,
  onNewBlueprint,
  isHome = true,
}: AppSidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  function commitEdit(id: string) {
    if (editTitle.trim()) onRename(id, editTitle.trim());
    setEditingId(null);
  }

  const isVisuallyCollapsed = isCollapsed && !isHovered;

  /** Collapsed rail: keep “New blueprint” + tile framed like Figma whenever we’re away from home. */
  const collapseNewBlueprintFramed = isVisuallyCollapsed && !isHome;

  return (
    <>
      <motion.aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          'h-full shrink-0 flex flex-col overflow-hidden transition-all duration-150 border border-stone-100 bg-white rounded-3xl shadow-sm'
        )}
        transition={{ duration: 0.10, ease: 'easeInOut' }}
        animate={isVisuallyCollapsed ? 'closed' : 'open'}
        variants={sidebarVariants}
      >
        {/* Fixed Header */}
        <div
          className={cn(
            'flex flex-col gap-5 pt-4 px-4 pb-4 z-10 bg-white shrink-0 w-full transition-all',
            // Collapsed: center logo + action in the narrow rail; expanded stretches full width.
            isVisuallyCollapsed ? 'items-center' : 'items-stretch'
          )}
        >
          {/* Header */}
          <div className={cn(
            "flex items-center shrink-0 w-full",
            isVisuallyCollapsed ? "justify-center" : "justify-between"
          )}>
            <Logo
              iconOnly={isVisuallyCollapsed}
              className={isVisuallyCollapsed ? 'shrink-0 justify-center' : undefined}
            />
            {!isVisuallyCollapsed && (
              <SidebarCollapsibleIcon
                isCollapsed={isCollapsed}
                onClick={() => setIsCollapsed(!isCollapsed)}
              />
            )}
          </div>

          {/* Action Button */}
          <SidebarMenuItem
            type="main-list"
            active={!currentBlueprintId && !pendingGeneration ? 'active' : 'inactive'}
            label="New Blueprint"
            isCollapsed={isVisuallyCollapsed}
            collapseNewBlueprintFramed={collapseNewBlueprintFramed}
            onClick={onNewBlueprint}
            className="shrink-0"
          />
        </div>

        {/* Scrollable Content */}
        <div className={cn(
          "flex-1 min-h-0 flex flex-col pr-0.5 w-full items-stretch"
        )}>
          {!isVisuallyCollapsed && (
            <ScrollArea className="flex-1 min-h-0 w-full">
              <div className="flex flex-col pb-4 pt-4 w-full px-4">
                <div className="flex items-center pl-[10px] shrink-0 w-full mb-2">
                  <p className="text-sm font-medium text-gray-400 tracking-normal leading-4">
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

                  {blueprints.map((blueprint) => {
                    const isSelected = blueprint.id === currentBlueprintId;
                    let labelContent: React.ReactNode = blueprint.title;

                    return (
                      <SidebarMenuItem
                        key={blueprint.id}
                        type="secondary-list"
                        active={isSelected ? 'active' : 'inactive'}
                        label={labelContent}
                        isPinned={blueprint.is_starred}
                        isCollapsed={false}
                        onClick={() => {
                          onSelect(blueprint);
                        }}
                        onPin={() => onStar(blueprint.id, !blueprint.is_starred)}
                        onRename={() => {
                          setEditingId(blueprint.id);
                          setEditTitle(blueprint.title);
                        }}
                        onDelete={() => setDeleteId(blueprint.id)}
                      />
                    );
                  })}
                </div>
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 mt-auto z-10 bg-white">
          <SidebarProfile isCollapsed={isVisuallyCollapsed} />
        </div>
      </motion.aside>

      <DeleteBlueprintModal
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) onDelete(deleteId);
        }}
      />

      <RenameBlueprintModal
        open={!!editingId}
        currentTitle={editTitle}
        onClose={() => setEditingId(null)}
        onConfirm={(newTitle) => {
          if (editingId) onRename(editingId, newTitle);
        }}
      />
    </>
  );
}

