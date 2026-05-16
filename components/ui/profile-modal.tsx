'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useClerk } from '@clerk/nextjs';
import { Pencil, BadgeCheck, AlertCircle, User as UserIcon, Save } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Divider } from '@/components/ui/divider';
import { DeleteAccountModal } from '@/components/ui/delete-account-modal';
import { actionToast } from '@/components/ui/alert-banner';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/text-input';

export interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { signOut } = useClerk();
  const overlayRef = useRef<HTMLDivElement>(null);
  
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // Dummy data for now, waiting for database integration
  const [name, setName] = useState('Hizkia St');
  const [email] = useState('hizkia@gmail.com');
  const isEmailVerified = true;
  const joinedDate = 'May 12, 2026';
  const lastActive = '1 hour ago';
  const avatarUrl = null;

  // Close on Escape
  useEffect(() => {
    if (!open) {
      setIsEditing(false); // reset state when closed
      return;
    }
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteModalOpen) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose, deleteModalOpen]);

  if (!open) return null;

  const modal = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" aria-modal="true" role="dialog">
      <div ref={overlayRef} className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />

      <div className="relative z-10 bg-white flex flex-col overflow-clip rounded-[24px] shadow-xl w-full max-w-[600px]">
        {/* Content */}
        <div className="flex flex-col w-full relative pb-5">
          
          {/* Header Cover & Avatar Section */}
          <div className="relative w-full pt-2 px-2 pb-6">
            {/* Dark Cover */}
            <div 
              className="absolute top-2 left-2 right-2 h-[96px] rounded-t-[20px] rounded-b-md overflow-hidden bg-stone-900"
              style={{
                backgroundImage: `radial-gradient(ellipse at 50% 0%, #44403b 0%, #302d29 50%, #1c1917 100%)`
              }}
            >
              {/* Optional vector patterns could go here */}
            </div>
            
            {/* Avatar & Info */}
            <div className="relative z-10 flex flex-col items-start px-4 pt-[48px]">
              <div className="relative size-[96px] rounded-full border-4 border-white shadow-sm bg-white overflow-hidden shrink-0">
                {avatarUrl ? (
                  <Image src={avatarUrl} alt={name} fill className="object-cover" />
                ) : (
                  <div className="w-full h-full bg-stone-100 flex items-center justify-center">
                    <UserIcon className="size-10 text-stone-400" />
                  </div>
                )}
              </div>
              
              <div className="mt-3">
                <h2 className="font-semibold text-lg leading-7 text-stone-800">{name}</h2>
                <p className="font-normal text-base text-gray-500">{email}</p>
              </div>
            </div>
          </div>

          {/* Form Fields */}
          <div className="flex flex-col gap-5 px-6">
            <Divider type="no-text" />
            
            <div className="flex gap-6 items-center w-full">
              <p className="flex-1 font-medium text-stone-800 text-base">Name</p>
              <div className="w-[380px] shrink-0">
                <div className={cn(
                  "bg-white border border-gray-300 rounded-lg px-3.5 py-2.5 shadow-sm transition-all",
                  isEditing && "border-stone-400 shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05),0px_0px_0px_2px_#d6d3d1]"
                )}>
                  {isEditing ? (
                    <TextInput
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full leading-tight"
                    />
                  ) : (
                    <p className="text-gray-500 text-base">{name}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-6 items-start w-full">
              <p className="flex-1 font-medium text-stone-800 text-base mt-2.5">Email</p>
              <div className="flex flex-col gap-2 w-[380px] shrink-0">
                <div className="bg-white border border-gray-300 rounded-lg px-3.5 py-2.5 shadow-sm">
                  <p className="text-gray-500 text-base">{email}</p>
                </div>
                <div>
                  {isEmailVerified ? (
                    <div className="inline-flex items-center gap-1 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                      <BadgeCheck className="size-3 text-green-700" />
                      <span className="font-medium text-xs text-green-700">Verified</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded-full">
                      <AlertCircle className="size-3 text-gray-600" />
                      <span className="font-medium text-xs text-gray-600">Unverified</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <Divider type="no-text" />

            <div className="flex gap-6 items-center w-full">
              <p className="flex-1 font-medium text-stone-800 text-base">Joined date</p>
              <div className="w-[380px] shrink-0 text-center">
                <p className="text-gray-500 text-base w-full text-left pl-3.5">{joinedDate}</p>
              </div>
            </div>

            <div className="flex gap-6 items-center w-full">
              <p className="flex-1 font-medium text-stone-800 text-base">Last active</p>
              <div className="w-[380px] shrink-0 text-center">
                <p className="text-gray-500 text-base w-full text-left pl-3.5">{lastActive}</p>
              </div>
            </div>

            <Divider type="no-text" />

            {/* Delete Account Row */}
            <div className="flex gap-6 items-center w-full">
              <p className="flex-1 font-medium text-stone-800 text-base">Delete account</p>
              <div className="shrink-0">
                <Button 
                  hierarchy="Secondary gray" 
                  destructive={true} 
                  size="sm"
                  className="w-[100px]" 
                  onClick={() => setDeleteModalOpen(true)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-stone-200 bg-white flex gap-4 px-6 py-5 w-full">
          <Button 
            hierarchy="Secondary gray" 
            size="sm" 
            className="flex-1 w-full" 
            onClick={() => {
              setIsEditing(false);
              onClose();
            }}
          >
            Cancel
          </Button>
          
          {isEditing ? (
            <Button 
              hierarchy="Primary" 
              size="sm" 
              className="flex-1 w-full" 
              onClick={() => {
                setIsEditing(false);
                actionToast.success('Profile updated', {
                  description:
                    'Account details and preferences have been successfully modified.',
                });
              }}
            >
              <Save className="size-4 mr-1.5" />
              Save
            </Button>
          ) : (
            <Button 
              hierarchy="Primary" 
              size="sm" 
              className="flex-1 w-full" 
              onClick={() => setIsEditing(true)}
            >
              <Pencil className="size-4 mr-1.5" />
              Edit
            </Button>
          )}
        </div>
      </div>

      <DeleteAccountModal 
        open={deleteModalOpen} 
        onClose={() => setDeleteModalOpen(false)} 
        onConfirm={() => {
          console.warn('Account deletion triggered');
          signOut();
        }} 
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
}
