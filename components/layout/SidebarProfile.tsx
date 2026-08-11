'use client';

import { cn } from '@/lib/utils';
import { ChevronUp, ChevronDown, ChevronRight, LogIn, Scale, Sparkles, LifeBuoy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useUser, useClerk } from '@clerk/nextjs';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { buttonInnerVariants, buttonVariants } from '@/components/ui/button';
import { ListMenu } from '@/components/ui/list-menu';
import { Progress } from '@/components/ui/progress';
import { ThemeSelector } from './sidebar/ThemeSelector';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { LogoutModal } from '@/components/ui/logout-modal';
import { ProfileModal } from '@/components/ui/profile-modal';
import { useGenerationQuota } from '@/lib/hooks/useGenerationQuota';

/** Returns up to 2 uppercase initials, e.g. "Hizkia Surya" → "HS" */
function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** Deterministic colour from name so avatar is stable across renders */
function getAvatarColor(name: string): string {
  const PALETTE = [
    'bg-orange-600', 'bg-amber-600', 'bg-emerald-700', 'bg-teal-700',
    'bg-sky-700', 'bg-indigo-600', 'bg-violet-700', 'bg-rose-700',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

interface SidebarProfileProps {
  className?: string;
  isCollapsed?: boolean;
}

export function SidebarProfile({ className, isCollapsed }: SidebarProfileProps) {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const { data: quota } = useGenerationQuota();
  const router = useRouter();

  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  /**
   * Accordion state for the "Help" section in the profile dropdown.
   * Kept in local state (not URL / cookies) — the accordion state is
   * transient per-open, so a fresh dropdown open starts collapsed. The
   * chevron on the Help toggle rotates 90° when expanded so the
   * affordance reads visually the same way it does in a native
   * disclosure widget.
   */
  const [helpExpanded, setHelpExpanded] = useState(false);

  if (!isLoaded) {
    return (
      <div
        className={cn(
          'border-t border-border-subtle p-4 w-full',
          isCollapsed && 'flex justify-center'
        )}
      >
        <div
          className={cn(
            'flex items-center gap-3',
            isCollapsed && 'justify-center'
          )}
        >
          <Skeleton className={cn('rounded-full shrink-0', isCollapsed ? 'size-8' : 'size-10')} />
          {!isCollapsed && (
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
          )}
        </div>
      </div>
    );
  }

  /**
   * Anonymous state (audit 2026-07-01, ChatGPT-style browse).
   *
   * When Clerk resolves without a user, the sidebar's profile slot swaps
   * from "avatar + quota + logout" to a compact "Sign in to save" CTA.
   * Everything above (blueprint list, templates button) still renders
   * because those surfaces are read-safe for anonymous — but the
   * account slot has no useful content to show, so we make it an
   * always-visible sign-in affordance instead. Anonymous visitors can
   * still fully browse; the CTA is discoverability for save/share.
   *
   * Design notes:
   *  - Expanded rail: pill-shaped Sign In button + secondary "Create
   *    account" link so both actions are within reach.
   *  - Collapsed rail (64px): single icon button so the affordance
   *    survives the width constraint. The tooltip on hover is provided
   *    by the button's aria-label.
   */
  if (!user) {
    return (
      <div
        className={cn(
          'border-t border-border-subtle flex flex-col w-full mt-auto bg-card p-4',
          isCollapsed && 'items-center',
          className
        )}
      >
        {isCollapsed ? (
          <Link
            href="/sign-in"
            aria-label="Sign in"
            className={cn(buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}
          >
            <span className={cn(buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}>
              <LogIn className="size-4" />
            </span>
          </Link>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              Sign in to save blueprints and share your workflows.
            </p>
            <Link
              href="/sign-in"
              className={cn(buttonVariants({ hierarchy: 'Primary', size: 'sm' }), 'w-full')}
            >
              <span className={cn(buttonInnerVariants({ hierarchy: 'Primary', size: 'sm' }))}>
                Sign in
              </span>
            </Link>
            <Link
              href="/sign-in"
              className="text-xs text-muted-foreground hover:text-foreground text-center"
            >
              Create an account
            </Link>
          </div>
        )}
      </div>
    );
  }

  const avatarUrl = user.imageUrl;
  const fullName = user.fullName || 'User';
  const email = user.primaryEmailAddress?.emailAddress;

  return (
    <div
      className={cn(
        'border-t border-border-subtle flex flex-col w-full mt-auto bg-card',
        className
      )}
    >
      {/* Generation budget pill — expanded sidebar only. Renders progress
          + "X/Y left" or "Unlimited" depending on the user's tier. The data
          comes from a module-level cache shared with the home page, so
          finishing a generation updates this in the same render tick. */}
      {!isCollapsed && quota && (
        <div className="flex flex-col gap-1.5 px-4 pt-3 pb-2 border-border-subtle">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Generation</p>
            <p className="text-xs font-medium text-foreground tabular-nums">
              {quota.unlimited
                ? 'Unlimited'
                : quota.daily
                  ? `${quota.daily.remaining}/${quota.daily.limit} left`
                  : '—'}
            </p>
          </div>
          {quota.unlimited ? (
            // Unlimited tier reads as "always full + always healthy" —
            // use the flowing orange shimmer so the bar visually sells
            // the affordance instead of sitting inert at 100%.
            <Progress
              value={100}
              aria-label="Generation quota: unlimited"
              indicatorClassName="bg-flow-orange"
            />
          ) : quota.daily ? (
            <Progress
              value={quota.daily.limit > 0 ? (quota.daily.remaining / quota.daily.limit) * 100 : 0}
              // a11y: without this, screen readers announce only the
              // numeric `aria-valuenow` ("100") with no context.
              // Pairing the number with "X of Y daily generations
              // remaining" matches the visible "X/Y left" copy above so
              // sighted + assistive-tech users get the same information.
              aria-label={`Generation quota: ${quota.daily.remaining} of ${quota.daily.limit} daily generations remaining`}
              indicatorClassName={cn(
                // Default healthy state: flowing orange gradient so the
                // bar feels "alive" while the user has capacity. The
                // warning + empty colors below OVERRIDE this class via
                // cn() order — warning still needs to be informational
                // (amber), but empty drops to a neutral stone tint so
                // the UI doesn't shout "ERROR" at a user who just used
                // their normal daily allowance.
                'bg-flow-orange',
                // Warning state: uses the design system's status-warning-icon
                // token (the saturated yellow used for warning icons + alert
                // chrome) so a future theme refresh updates this with the rest.
                quota.daily.remaining > 0 && quota.daily.remaining <= 2 && 'bg-status-warning-icon bg-none animate-none',
                // Empty state: neutral muted token reads as "depleted" rather
                // than "broken". Theme-aware via the semantic token so the
                // indicator stays visible in dark mode.
                quota.daily.remaining === 0 && 'bg-muted bg-none animate-none',
              )}
            />
          ) : (
            <Progress value={0} aria-label="Generation quota unknown" />
          )}
        </div>
      )}

      <div
        className={cn(
          'flex items-center gap-3 p-4',
          isCollapsed && 'justify-center'
        )}
      >
        <div
          className={cn(
            'relative rounded-full shrink-0 overflow-hidden',
            // Smaller in the rail so it fits the 64px collapsed column; full
            // size when the sidebar is expanded so it reads next to the name.
            isCollapsed ? 'size-8' : 'size-10'
          )}
        >
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={fullName}
              fill
              // Avatar renders at 32-40px; tell the optimizer so it
              // doesn't fetch a full-size image (fixes the Next.js
              // "fill without sizes" console warning + saves bytes).
              sizes="40px"
              className="object-cover"
            />
          ) : (
            <div className={cn('w-full h-full flex items-center justify-center', getAvatarColor(fullName))}>
              <span
                className={cn(
                  'text-white font-semibold leading-none select-none',
                  isCollapsed ? 'text-xs' : 'text-sm'
                )}
              >
                {getInitials(fullName)}
              </span>
            </div>
          )}
        </div>

        {!isCollapsed && (
          <>
            <div className="flex flex-col flex-1 min-w-0">
              <p className="font-medium text-foreground text-base leading-6 truncate">
                {fullName}
              </p>
              <p className="text-muted-foreground text-sm leading-5 truncate">
                {email}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Open profile menu"
                className={cn(buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}
              >
                <span
                  className={cn(
                    buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
                  )}
                >
                  <ChevronUp className="size-4" />
                </span>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                side="top"
                sideOffset={8}
                className="w-[246px] p-1.5 flex flex-col gap-0 rounded-xl border border-border shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]"
              >
                <div className="flex items-center justify-between px-2 py-1 h-10">
                  <span className="text-base font-medium text-foreground">Theme</span>
                  <ThemeSelector />
                </div>

                <DropdownMenuSeparator className="bg-muted" />

                <ListMenu
                  label="Profile"
                  onClick={() => setProfileModalOpen(true)}
                  rightElement={<ChevronRight className="size-4 text-foreground" />}
                />

                <ListMenu
                  label="Shared blueprints"
                  onClick={() => router.push('/shared-blueprints')}
                  rightElement={<ChevronRight className="size-4 text-foreground" />}
                />

                {/* Help — accordion within the same dropdown. The toggle
                    uses `preventClose` so clicking it flips the sub-list
                    open/closed WITHOUT dismissing the outer dropdown.
                    Chevron rotates 90° to communicate the disclosure
                    state (matches the pattern used by other accordions
                    in the app; no new icon needed). */}
                <ListMenu
                  label="Help"
                  preventClose
                  onClick={() => setHelpExpanded((v) => !v)}
                  rightElement={
                    helpExpanded ? (
                      <ChevronDown className="size-4 text-foreground" />
                    ) : (
                      <ChevronRight className="size-4 text-foreground" />
                    )
                  }
                />
                {helpExpanded && (
                  <div className="flex flex-col pl-2">
                    <ListMenu
                      variant="sm"
                      leftIcon={<Scale className="text-muted-foreground" />}
                      label="Terms & Privacy"
                      onClick={() => router.push('/privacy')}
                      rightElement={<ChevronRight className="size-3.5 text-muted-foreground" />}
                    />
                    <ListMenu
                      variant="sm"
                      leftIcon={<Sparkles className="text-muted-foreground" />}
                      label="Release notes"
                      onClick={() => router.push('/release-notes')}
                      rightElement={<ChevronRight className="size-3.5 text-muted-foreground" />}
                    />
                    <ListMenu
                      variant="sm"
                      leftIcon={<LifeBuoy className="text-muted-foreground" />}
                      label="Help center"
                      onClick={() => router.push('/help')}
                      rightElement={<ChevronRight className="size-3.5 text-muted-foreground" />}
                    />
                  </div>
                )}

                <ListMenu
                  label="Log Out"
                  onClick={() => setLogoutModalOpen(true)}
                  rightElement={<ChevronRight className="size-4 text-foreground" />}
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>

      <LogoutModal
        open={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={() => signOut()}
      />

      <ProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}
