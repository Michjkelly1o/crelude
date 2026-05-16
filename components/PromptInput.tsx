'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

import { InputDropdown } from '@/components/ui/input-dropdown';
import { Button } from '@/components/ui/button';
import type { BlueprintFormValues } from '@/lib/types';

const COMFORT_OPTIONS = [
  { value: 'visual' as const, label: 'Visual / No-Code' },
  { value: 'scripter' as const, label: 'Scripter / Low-Code' },
];

const GOAL_OPTIONS = [
  { value: 'personal' as const, label: 'Personal tool' },
  { value: 'saas' as const, label: 'Scalable SaaS' },
];

interface UseAutoResizeTextareaProps {
  minHeight: number;
  maxHeight?: number;
}

function useAutoResizeTextarea({ minHeight, maxHeight }: UseAutoResizeTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(
    (reset?: boolean) => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      if (reset) {
        textarea.style.height = `${minHeight}px`;
        return;
      }

      textarea.style.height = `${minHeight}px`;

      const newHeight = Math.max(
        minHeight,
        Math.min(textarea.scrollHeight, maxHeight ?? Number.POSITIVE_INFINITY)
      );

      textarea.style.height = `${newHeight}px`;
    },
    [minHeight, maxHeight]
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = `${minHeight}px`;
    }
  }, [minHeight]);

  useEffect(() => {
    const handleResize = () => adjustHeight();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [adjustHeight]);

  return { textareaRef, adjustHeight };
}

interface PromptInputProps {
  onSubmit: (values: BlueprintFormValues) => void;
  initialValues?: BlueprintFormValues;
  isLoading?: boolean;
}

/**
 * The main prompt input area for the canvas page.
 * Replaces InputForm and matches the new "PromptInput" container design in Figma.
 */
export function PromptInput({ onSubmit, initialValues, isLoading = false }: PromptInputProps) {
  const [inputText, setInputText] = useState(initialValues?.inputText ?? '');
  const [comfortLevel, setComfortLevel] = useState<'visual' | 'scripter'>(
    initialValues?.comfortLevel ?? 'visual'
  );
  const [primaryGoal, setPrimaryGoal] = useState<'personal' | 'saas'>(
    initialValues?.primaryGoal ?? 'personal'
  );

  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: 72,
    maxHeight: 150,
  });

  useEffect(() => {
    if (!initialValues) return;
    setInputText(initialValues.inputText ?? '');
    setComfortLevel(initialValues.comfortLevel);
    setPrimaryGoal(initialValues.primaryGoal);
    requestAnimationFrame(() => adjustHeight());
  }, [
    initialValues?.inputText,
    initialValues?.comfortLevel,
    initialValues?.primaryGoal,
    adjustHeight,
  ]);

  function submit() {
    if (!inputText.trim() || isLoading) return;
    onSubmit({ inputText: inputText.trim(), comfortLevel, primaryGoal });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submit();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && inputText.trim() && !isLoading) {
      e.preventDefault();
      submit();
    }
  }

  const comfort = COMFORT_OPTIONS.find((o) => o.value === comfortLevel)!;
  const goal = GOAL_OPTIONS.find((o) => o.value === primaryGoal)!;

  const isFilled = inputText.trim().length > 0;

  return (
    <div className="bg-white border border-stone-100 border-solid drop-shadow-[0px_2px_2px_rgba(0,0,0,0.02)] flex flex-col gap-[6px] items-start justify-center p-[6px] relative rounded-[24px] w-[640px] max-w-full">
      <div className={cn(
        "border border-solid flex min-h-[120px] items-start overflow-clip p-[16px] relative rounded-[20px] shrink-0 w-full transition-colors",
        isFilled ? "border-stone-200 border-2" : "border-stone-100"
      )}>
        <textarea
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          placeholder="Describe your project workflow..."
          disabled={isLoading}
          ref={textareaRef}
          className={cn(
            "flex flex-1 flex-col font-normal justify-center min-w-px overflow-y-auto relative text-base w-full",
            "resize-none border-0 bg-transparent p-1 shadow-none leading-6 outline-none",
            "[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]",
            isFilled ? "text-stone-800" : "text-gray-500 placeholder:text-gray-500"
          )}
        />
      </div>

      <div className="flex items-center justify-between px-[4px] py-[8px] relative rounded-[20px] shrink-0 w-full">
        <div className="flex gap-[12px] items-center relative shrink-0">
          <InputDropdown
            value={comfortLevel}
            onChange={(val) => setComfortLevel(val as any)}
            options={COMFORT_OPTIONS}
            disabled={isLoading}
            className="w-auto min-w-[148px] max-w-[min(100%,280px)] shrink-0"
          />

          <InputDropdown
            value={primaryGoal}
            onChange={(val) => setPrimaryGoal(val as any)}
            options={GOAL_OPTIONS}
            disabled={isLoading}
            className="w-auto min-w-[132px] max-w-[min(100%,280px)] shrink-0"
          />
        </div>

        <Button
          onClick={submit}
          disabled={!isFilled || isLoading}
          hierarchy="Primary"
          size="sm"
          icon="False"
          className="w-[130px]"
        >
          <Zap className={cn("size-4", isLoading && "animate-pulse")} />
          {isLoading ? 'Generating' : 'Generate'}
        </Button>
      </div>
    </div>
  );
}
