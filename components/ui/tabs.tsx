'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { ChildTab } from '@/components/ui/child-tab';

// Figma Node: 1618-2198 — tabs shell: bg-stone-100, p-1, gap-1 (4px), rounded-[12px]

export interface TabItem {
  value: string;
  label: string;
  icon?: LucideIcon;
}

export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function Tabs({ tabs, value, onChange, className }: TabsProps) {
  return (
    <div
      className={cn(
        'relative flex items-start gap-1 overflow-hidden rounded-[16px] bg-stone-100 p-1',
        className
      )}
    >
      {tabs.map((tab) => (
        <ChildTab
          key={tab.value}
          label={tab.label}
          icon={tab.icon}
          type={tab.value === value ? 'active' : 'Default'}
          onClick={() => onChange(tab.value)}
          className="min-w-0 flex-1"
        />
      ))}
    </div>
  );
}