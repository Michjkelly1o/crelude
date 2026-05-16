'use client';

import { cn } from '@/lib/utils';
import { ChevronUp, ChevronRight, User as UserIcon } from 'lucide-react';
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
import { ThemeSelector } from './sidebar/ThemeSelector';
import { useState } from 'react';
import Image from 'next/image';
import { LogoutModal } from '@/components/ui/logout-modal';
import { ProfileModal } from '@/components/ui/profile-modal';

interface SidebarProfileProps {
  className?: string;
  isCollapsed?: boolean;
}

export function SidebarProfile({ className, isCollapsed }: SidebarProfileProps) {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  if (!isLoaded) {
    return (
      <div
        className={cn(
          'border-t border-stone-100 p-4 w-full',
          isCollapsed && 'flex justify-center'
        )}
      >
        <div
          className={cn(
            'flex items-center gap-3',
            isCollapsed && 'justify-center'
          )}
        >
          <Skeleton className="size-10 rounded-full shrink-0" />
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

  const avatarUrl = user?.imageUrl;
  const fullName = user?.fullName || 'User';
  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <div
      className={cn(
        'border-t border-stone-100 flex items-center gap-3 p-4 w-full mt-auto bg-white',
        isCollapsed && 'justify-center',
        className
      )}
    >
      <div className="relative size-10 rounded-full shrink-0 overflow-hidden">
        {avatarUrl ? (
          <Image
            src={avatarUrl}
            alt={fullName}
            fill
            className="object-cover"
          />
        ) : (
          <div className="w-full h-full bg-stone-100 flex items-center justify-center">
            <UserIcon className="size-5 text-stone-400" />
          </div>
        )}
      </div>

      {!isCollapsed && (
        <>
          <div className="flex flex-col flex-1 min-w-0">
            <p className="font-medium text-stone-800 text-base leading-6 truncate">
              {fullName}
            </p>
            <p className="text-gray-400 text-sm leading-5 truncate">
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
              className="w-[246px] p-2 flex flex-col gap-0 rounded-xl border border-stone-200 shadow-lg"
            >
              <div className="flex items-center justify-between px-2 py-1 h-10">
                <span className="text-base font-medium text-stone-800">Theme</span>
                <ThemeSelector />
              </div>

              <DropdownMenuSeparator className="bg-stone-100" />

              <ListMenu
                label="Profile"
                onClick={() => setProfileModalOpen(true)}
                rightElement={<ChevronRight className="size-4 text-stone-800" />}
              />

              <ListMenu
                label="About"
                rightElement={<ChevronRight className="size-4 text-stone-800" />}
              />

              <ListMenu
                label="Log Out"
                onClick={() => setLogoutModalOpen(true)}
                rightElement={<ChevronRight className="size-4 text-stone-800" />}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}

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
