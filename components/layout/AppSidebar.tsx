'use client';

import { useState } from 'react';
import { useAuth, SignInButton, UserButton } from '@clerk/nextjs';
import { motion } from 'framer-motion';
import {
  Pencil,
  Trash2,
  FileText,
  Check,
  X,
  Layers,
  Plus,
  MoreVertical,
  Pin,
  PinOff,
  Loader2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import type { Blueprint } from '@/lib/types';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

const sidebarVariants = {
  open: { width: '15rem' },
  closed: { width: '3.05rem' },
};

const contentVariants = {
  open: { display: 'block', opacity: 1 },
  closed: { display: 'block', opacity: 1 },
};

const labelVariants = {
  open: { x: 0, opacity: 1, transition: { x: { stiffness: 1000, velocity: -100 } } },
  closed: { x: -20, opacity: 0, transition: { x: { stiffness: 100 } } },
};

const transitionProps = {
  type: 'tween' as const,
  ease: 'easeOut' as const,
  duration: 0.2,
};

interface AppSidebarProps {
  blueprints: Blueprint[];
  loading?: boolean;
  /** In-flight generation (not yet saved). Shown at top with loading UI. */
  pendingGeneration?: { id: string; preview: string } | null;
  /** Main panel is showing the generating state for this pending item. */
  selectedPending?: boolean;
  onSelectPending?: () => void;
  currentBlueprintId?: string;
  onSelect: (blueprint: Blueprint) => void;
  onStar: (id: string, isStarred: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNewBlueprint?: () => void;
}

export function AppSidebar({
  blueprints,
  loading = false,
  pendingGeneration = null,
  selectedPending = false,
  onSelectPending,
  currentBlueprintId,
  onSelect,
  onStar,
  onRename,
  onDelete,
  onNewBlueprint,
}: AppSidebarProps) {
  const { isSignedIn, isLoaded: authLoaded } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);

  function commitEdit(id: string) {
    if (editTitle.trim()) onRename(id, editTitle.trim());
    setEditingId(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditTitle('');
  }

  return (
    <>
      <motion.aside
        className={cn(
          'fixed left-0 top-0 z-40 h-svh shrink-0 border-r border-border bg-background'
        )}
        initial={isCollapsed ? 'closed' : 'open'}
        animate={isCollapsed ? 'closed' : 'open'}
        variants={sidebarVariants}
        transition={transitionProps}
        onMouseEnter={() => setIsCollapsed(false)}
        onMouseLeave={() => setIsCollapsed(true)}
        aria-label="Workspace sidebar"
      >
        <motion.div
          className="relative z-40 flex h-full shrink-0 flex-col text-muted-foreground transition-colors"
          variants={contentVariants}
        >
          <div className="flex h-full flex-col">
            {/* App name + logo — static, not interactive */}
            <div className="flex h-[52px] w-full shrink-0 items-center gap-2 px-2.5 py-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary shadow-sm">
                <Layers className="h-4 w-4 text-primary-foreground" aria-hidden />
              </div>
              <motion.span
                variants={labelVariants}
                animate={isCollapsed ? 'closed' : 'open'}
                className="min-w-0 flex-1"
              >
                {!isCollapsed && (
                  <span className="block truncate text-sm font-semibold text-foreground">
                    Tech Blueprint
                  </span>
                )}
              </motion.span>
            </div>

            <div className="flex min-h-0 w-full flex-1 flex-col">
              <ScrollArea className="min-h-0 flex-1 p-2">
                <div className="flex w-full flex-col gap-1">
                  {onNewBlueprint && (
                    <button
                      type="button"
                      onClick={onNewBlueprint}
                      className={cn(
                        'flex h-9 w-full flex-row items-center rounded-md px-2 py-1.5 text-left transition',
                        'hover:bg-muted hover:text-primary'
                      )}
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <motion.span
                        variants={labelVariants}
                        animate={isCollapsed ? 'closed' : 'open'}
                        className="min-w-0"
                      >
                        {!isCollapsed && (
                          <span className="ml-2 text-sm font-medium text-foreground">
                            New blueprint
                          </span>
                        )}
                      </motion.span>
                    </button>
                  )}

                  <div className={cn('mt-3 flex flex-col gap-1', isCollapsed && 'mt-2')}>
                  {/* Section label — hidden when collapsed; title "Blueprint" (no icon) */}
                  {!isCollapsed && (
                    <div className="flex items-center gap-2 px-2 py-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Blueprint
                      </span>
                      {(blueprints.length > 0 || pendingGeneration) && (
                        <Badge variant="secondary" className="h-5 shrink-0 px-1.5 text-[10px]">
                          {blueprints.length + (pendingGeneration ? 1 : 0)}
                        </Badge>
                      )}
                    </div>
                  )}

                  {pendingGeneration && onSelectPending ? (
                    <button
                      type="button"
                      onClick={onSelectPending}
                      className={cn(
                        'group relative mb-1 flex w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-2 text-left transition-colors',
                        selectedPending ? 'bg-muted text-foreground' : 'hover:bg-muted/80',
                        isCollapsed && 'justify-center px-1 py-2'
                      )}
                      aria-busy="true"
                      aria-label="Blueprint generating"
                    >
                      {isCollapsed ? (
                        <Loader2
                          className="h-4 w-4 shrink-0 animate-spin text-primary"
                          aria-hidden
                        />
                      ) : (
                        <>
                          <Loader2
                            className="h-3.5 w-3.5 shrink-0 animate-spin text-primary"
                            aria-hidden
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-foreground">
                              Generating
                            </p>
                            <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
                              {pendingGeneration.preview}
                            </p>
                          </div>
                        </>
                      )}
                    </button>
                  ) : null}

                  {loading ? (
                    <div className="flex flex-col gap-3 px-1 py-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex items-start gap-2">
                          <Skeleton className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded" />
                          <div className="flex-1 space-y-1.5">
                            <Skeleton className="h-3.5 w-full rounded" />
                            <Skeleton className="h-3 w-16 rounded" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : blueprints.length === 0 && !pendingGeneration ? (
                    <div className="flex flex-col items-center gap-2 px-2 py-8 text-center">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                        <FileText className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <motion.div
                        variants={labelVariants}
                        animate={isCollapsed ? 'closed' : 'open'}
                        className="w-full"
                      >
                        {!isCollapsed && (
                          <>
                            <p className="text-sm font-medium text-foreground">No blueprints yet</p>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                              Generate one from the main panel.
                            </p>
                          </>
                        )}
                      </motion.div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-0.5 pb-2">
                      {blueprints.map((blueprint) => {
                        const isSelected =
                          blueprint.id === currentBlueprintId && !selectedPending;
                        const isEditing = editingId === blueprint.id;
                        return (
                          <div
                            key={blueprint.id}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (!isEditing) onSelect(blueprint);
                              }
                            }}
                            className={cn(
                              'group relative flex w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-2 transition-colors',
                              isSelected ? 'bg-muted text-foreground' : 'hover:bg-muted/80',
                              isCollapsed && 'justify-center px-1 py-2'
                            )}
                            onClick={() => {
                              if (!isEditing) onSelect(blueprint);
                            }}
                          >
                            {isCollapsed && !isEditing ? (
                              <FileText
                                className="h-4 w-4 shrink-0 text-muted-foreground"
                                aria-hidden
                              />
                            ) : (
                              <>
                                <FileText
                                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                  aria-hidden
                                />

                                <div className="min-w-0 flex-1">
                                  {isEditing ? (
                                    <div
                                      className="flex items-center gap-1"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') commitEdit(blueprint.id);
                                          if (e.key === 'Escape') cancelEdit();
                                        }}
                                        className="w-full rounded border border-input bg-background px-1.5 py-0.5 text-xs outline-none focus:ring-1 focus:ring-ring"
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        onClick={() => commitEdit(blueprint.id)}
                                        className="p-0.5 text-primary"
                                      >
                                        <Check className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={cancelEdit}
                                        className="p-0.5 text-muted-foreground"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <motion.div
                                      variants={labelVariants}
                                      animate="open"
                                      className="min-w-0"
                                    >
                                      <p className="truncate text-sm leading-tight text-foreground">
                                        {blueprint.title}
                                      </p>
                                    </motion.div>
                                  )}
                                </div>

                            {!isEditing && (
                              <div
                                className="relative flex h-7 w-7 shrink-0 items-center justify-center"
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => e.stopPropagation()}
                              >
                                {blueprint.is_starred && (
                                  <Pin
                                    className={cn(
                                      'pointer-events-none absolute h-4 w-4 fill-none stroke-foreground stroke-[1.5] text-foreground',
                                      'group-hover:hidden',
                                      openActionsId === blueprint.id && 'hidden'
                                    )}
                                    aria-hidden
                                  />
                                )}
                                <div
                                  className={cn(
                                    'hidden h-full w-full items-center justify-center',
                                    'group-hover:flex group-focus-within:flex',
                                    openActionsId === blueprint.id && 'flex'
                                  )}
                                >
                                  <DropdownMenu
                                    modal={false}
                                    onOpenChange={(open) =>
                                      setOpenActionsId(open ? blueprint.id : null)
                                    }
                                  >
                                    <DropdownMenuTrigger
                                      className={cn(
                                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                                        'text-muted-foreground outline-none hover:bg-muted hover:text-foreground',
                                        'focus-visible:ring-2 focus-visible:ring-ring'
                                      )}
                                      aria-label="Blueprint actions"
                                    >
                                      <MoreVertical className="h-4 w-4" />
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48">
                                      <DropdownMenuItem
                                        className="gap-2"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditingId(blueprint.id);
                                          setEditTitle(blueprint.title);
                                        }}
                                      >
                                        <Pencil className="h-4 w-4" />
                                        Rename
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        className="gap-2"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onStar(blueprint.id, !blueprint.is_starred);
                                        }}
                                      >
                                        {blueprint.is_starred ? (
                                          <PinOff className="h-4 w-4 fill-none stroke-foreground stroke-[1.5]" />
                                        ) : (
                                          <Pin className="h-4 w-4 fill-none stroke-foreground stroke-[1.5]" />
                                        )}
                                        {blueprint.is_starred ? 'Unpin' : 'Pin to top'}
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        variant="destructive"
                                        className="gap-2"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteId(blueprint.id);
                                        }}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                        Delete
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  </div>
                </div>
              </ScrollArea>

              {/* Footer */}
              <div className="mt-auto flex flex-col gap-1 border-t border-border p-2">
                <div className="px-1">
                  <ThemeToggle isCollapsed={isCollapsed} />
                </div>

                <div className="min-h-[36px]">
                  {!authLoaded ? (
                    <Skeleton className="h-9 w-full rounded-md" />
                  ) : isSignedIn ? (
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-md px-1 py-1',
                        !isCollapsed && 'px-2'
                      )}
                    >
                      <UserButton
                        appearance={{
                          elements: {
                            avatarBox: 'h-7 w-7',
                            userButtonPopoverCard: 'z-[100]',
                          },
                        }}
                      />
                      <motion.span
                        variants={labelVariants}
                        animate={isCollapsed ? 'closed' : 'open'}
                        className="min-w-0 flex-1"
                      >
                        {!isCollapsed && (
                          <span className="text-sm font-medium text-foreground">Account</span>
                        )}
                      </motion.span>
                    </div>
                  ) : (
                    <div className="px-1">
                      <SignInButton mode="modal">
                        <Button
                          variant="ghost"
                          size="sm"
                          className={cn('h-9 w-full justify-start gap-2 px-2', isCollapsed && 'px-0')}
                        >
                          <Layers className="h-4 w-4 shrink-0" />
                          {!isCollapsed && <span className="text-sm">Sign in</span>}
                        </Button>
                      </SignInButton>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.aside>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Blueprint?</AlertDialogTitle>
            <AlertDialogDescription>
              This blueprint will be permanently deleted. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (deleteId) onDelete(deleteId);
                setDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
