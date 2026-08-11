'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, SendHorizontal, ChevronDown } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

import { InputDropdown, type InputDropdownOption } from '@/components/ui/input-dropdown';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ListMenu } from '@/components/ui/list-menu';
import type { BlueprintFormValues } from '@/lib/types';
import { MAX_PROJECT_DESCRIPTION_LENGTH } from '@/lib/guardrails/prompt-injection';

/**
 * Phase 6.9 — narrow types end-to-end.
 *
 * The dropdowns hold a string value, but the form state must be one of two
 * known unions. Declaring the option arrays with a narrow per-element value
 * type — `ComfortOption` / `GoalOption` — plus value-validating guards at
 * the setter boundary eliminates the `as any` casts that the audit § 2.6
 * flagged. A typo on either side now fails at the type level.
 */
type ComfortValue = 'visual' | 'scripter';
type GoalValue = 'personal' | 'saas';

type ComfortOption = InputDropdownOption & { value: ComfortValue };
type GoalOption = InputDropdownOption & { value: GoalValue };

const COMFORT_OPTIONS: ComfortOption[] = [
  { value: 'visual', label: 'No-Code' },
  { value: 'scripter', label: 'Low-Code' },
];

// Desktop labels are more verbose; mobile uses compact labels from above.
// Same value union as COMFORT_OPTIONS — the labels differ, not the values.
const COMFORT_OPTIONS_DESKTOP: ComfortOption[] = [
  { value: 'visual', label: 'Visual / No-Code' },
  { value: 'scripter', label: 'Scripter / Low-Code' },
];

const GOAL_OPTIONS: GoalOption[] = [
  { value: 'personal', label: 'Personal tool' },
  { value: 'saas', label: 'Scalable SaaS' },
];

const COMFORT_VALUES = new Set<string>(COMFORT_OPTIONS.map((o) => o.value));
const GOAL_VALUES = new Set<string>(GOAL_OPTIONS.map((o) => o.value));

const toComfortValue = (v: string): ComfortValue | null =>
  COMFORT_VALUES.has(v) ? (v as ComfortValue) : null;
const toGoalValue = (v: string): GoalValue | null =>
  GOAL_VALUES.has(v) ? (v as GoalValue) : null;

/**
 * Mobile-only dropdown trigger: plain text + chevron, no border/background.
 * Matches the Figma mobile prompt input design (node 1802-7643).
 */
function MobileLinkDropdown({
  value,
  onChange,
  options,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  options: InputDropdownOption[];
  disabled?: boolean;
}) {
  const selected = options.find((o) => o.value === value) ?? options[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className="flex items-center gap-0.5 outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="text-sm font-medium text-foreground whitespace-nowrap">
          {selected.label}
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        // Audit § 1.3 — `shift` on both axes keeps the menu inside the
        // viewport on narrow phones even after the prompt textarea has
        // grown to multiple lines. `collisionPadding={8}` leaves a small
        // safety margin so the menu never sits flush against the edge.
        // Without these props the menu clipped off the right edge of an
        // iPhone-SE-class viewport.
        collisionAvoidance={{ side: 'shift', align: 'shift' }}
        collisionPadding={8}
        className="bg-card border border-border p-1 rounded-[12px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)] w-max max-w-[calc(100vw-16px)] flex flex-col gap-0"
      >
        {options.map((opt) => (
          <ListMenu
            key={opt.value}
            onClick={() => onChange(opt.value)}
            variant="sm"
            label={opt.label}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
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
/**
 * Audit § 2.14 — sessionStorage key for the prompt draft. Persisting
 * across sidebar open/close (and even an accidental tab refresh) so
 * users never lose what they typed. Tied to sessionStorage (not
 * localStorage) so multiple browser windows stay independent and the
 * draft clears naturally on browser quit.
 */
const PROMPT_DRAFT_STORAGE_KEY = 'tba_prompt_draft_v1';

function readPromptDraft(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(PROMPT_DRAFT_STORAGE_KEY);
  } catch {
    return null; // private mode / disabled storage — best-effort
  }
}

function writePromptDraft(value: string) {
  if (typeof window === 'undefined') return;
  try {
    if (value.length === 0) {
      window.sessionStorage.removeItem(PROMPT_DRAFT_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(PROMPT_DRAFT_STORAGE_KEY, value);
    }
  } catch {
    /* see readPromptDraft */
  }
}

export function PromptInput({ onSubmit, initialValues, isLoading = false }: PromptInputProps) {
  const [inputText, setInputText] = useState(
    () => initialValues?.inputText ?? readPromptDraft() ?? '',
  );
  const [comfortLevel, setComfortLevel] = useState<ComfortValue>(
    initialValues?.comfortLevel ?? 'visual',
  );
  const [primaryGoal, setPrimaryGoal] = useState<GoalValue>(
    initialValues?.primaryGoal ?? 'personal',
  );
  // Persist the draft after each keystroke so sidebar open/close + reload
  // don't drop what the user typed. Cleared on submit (see `submit` below).
  useEffect(() => {
    writePromptDraft(inputText);
  }, [inputText]);

  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: 74, // Figma h-[82px] container minus 4px padding top/bottom
    maxHeight: 150,
  });

  /*
   * Phase 6.8 — was `useEffect(() => setInputText/...(initialValues.X), [...])`
   * which triggered a guaranteed cascading render on every parent-prop change.
   * The React docs prescribe the "adjust state during render" pattern instead:
   * track the previous `initialValues` reference in state; when it changes,
   * reset the form state inline. React allows setState during the same render
   * if you also call setState on the tracking key — it short-circuits commit
   * and re-runs the render function with the new values, no extra commit.
   *
   * The DOM-measure side effect (textarea autoresize) stays in useEffect
   * below; it's a real side effect, not a state mirror.
   */
  const [prevInitialValues, setPrevInitialValues] = useState(initialValues);
  if (initialValues !== prevInitialValues) {
    setPrevInitialValues(initialValues);
    setInputText(initialValues?.inputText ?? '');
    setComfortLevel(initialValues?.comfortLevel ?? 'visual');
    setPrimaryGoal(initialValues?.primaryGoal ?? 'personal');
  }

  useEffect(() => {
    // Re-measure the textarea height whenever the bound text changes — this
    // is a DOM read against the rendered <textarea>, NOT a state mirror.
    requestAnimationFrame(() => adjustHeight());
  }, [inputText, adjustHeight]);

  function submit() {
    if (!inputText.trim() || isLoading) return;
    onSubmit({
      inputText: inputText.trim(),
      comfortLevel,
      primaryGoal,
    });
    // Audit § 2.14 — clear the persisted draft on successful submit so
    // the next session-storage read returns an empty string. Without
    // this the prompt would re-populate after navigating away.
    writePromptDraft('');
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

  // Audit § 2.13 — `animate-pulse` is zeroed under
  // `@media (prefers-reduced-motion: reduce)` globally, which means
  // the icon stops giving feedback while the request is in flight for
  // sensitive users. Swap to a non-animated spinner glyph in that mode.
  const prefersReducedMotion = useReducedMotion();

  // Counter UI removed — the visible "X / Y" caused visual noise next
  // to the submit button. The browser-native `maxLength` cap on the
  // textarea still hard-stops typing at MAX_PROJECT_DESCRIPTION_LENGTH
  // (1500), so users can't run over without seeing why.

  return (
    // Figma node 1802:7643 — rounded-[20px], p-[12px], gap-[8px]
    <div className={cn(
      "flex border shadow-[0px_2px_2px_0px_rgba(0,0,0,0.02)] bg-card flex-col gap-[8px] items-start justify-center relative rounded-[20px] w-full sm:w-[640px] max-w-full p-[12px]",
      isFilled ? "border-stone-400" : "border-border"
    )}>
      {/* Textarea area — Figma: 82px, p-[4px]. `min-h-[82px]` (not
          `h-[82px]`) so the wrapper grows with the textarea when the
          auto-resize hook bumps the textarea height up to `maxHeight`
          (150px). With a hard `h-[82px]`, the textarea overflowed its
          container and painted OUTSIDE the rounded card border. */}
      <div className="flex min-h-[82px] items-start p-[4px] relative shrink-0 w-full">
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
          // `maxLength` enforces the server cap
          // (`MAX_PROJECT_DESCRIPTION_LENGTH` = 5000) natively so the
          // user can't paste over the limit and then hit a 422 dead end.
          maxLength={MAX_PROJECT_DESCRIPTION_LENGTH}
          className={cn(
            "flex flex-1 flex-col font-normal justify-center min-w-px overflow-y-auto relative text-sm w-full",
            "resize-none border-0 p-0 shadow-none leading-5 outline-none",
            // Visible scrollbar — appears once the textarea hits its
            // 150px maxHeight and the user keeps typing. Previously
            // hidden via `[&::-webkit-scrollbar]:hidden`
            // / `scrollbar-width:none` / `-ms-overflow-style:none`,
            // which made the overflow state silent.
            isFilled ? "text-foreground" : "text-muted-foreground placeholder:text-muted-foreground"
          )}
        />
      </div>

      {/* Bottom row — Figma: gap-[12px] between dropdowns, no extra padding needed */}
      <div className="flex items-center justify-between relative shrink-0 w-full">
        <div className="flex gap-[12px] items-center relative shrink-0">
          {/* Desktop: Secondary gray pill buttons */}
          <div className="hidden sm:flex gap-[12px] items-center">
            <InputDropdown
              value={comfortLevel}
              onChange={(val) => {
                const next = toComfortValue(val);
                if (next) setComfortLevel(next);
              }}
              options={COMFORT_OPTIONS_DESKTOP}
              disabled={isLoading}
              className="w-fit shrink-0"
            />
            <InputDropdown
              value={primaryGoal}
              onChange={(val) => {
                const next = toGoalValue(val);
                if (next) setPrimaryGoal(next);
              }}
              options={GOAL_OPTIONS}
              disabled={isLoading}
              className="w-fit shrink-0"
            />
          </div>

          {/* Mobile: plain link-style triggers (no border, no bg) */}
          <div className="flex sm:hidden gap-[12px] items-center">
            <MobileLinkDropdown
              value={comfortLevel}
              onChange={(val) => {
                const next = toComfortValue(val);
                if (next) setComfortLevel(next);
              }}
              options={COMFORT_OPTIONS}
              disabled={isLoading}
            />
            <MobileLinkDropdown
              value={primaryGoal}
              onChange={(val) => {
                const next = toGoalValue(val);
                if (next) setPrimaryGoal(next);
              }}
              options={GOAL_OPTIONS}
              disabled={isLoading}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            onClick={submit}
            disabled={!isFilled || isLoading}
            hierarchy="Primary"
            size="sm"
            icon="Only"
            // Audit § 3.x — the icon-only button announced as just
            // "button" to screen readers. The dynamic label distinguishes
            // the in-flight state so AT users hear "Generating blueprint"
            // instead of a stale "Generate blueprint" while we wait.
            aria-label={isLoading ? 'Generating blueprint' : 'Generate blueprint'}
          >
            {isLoading && prefersReducedMotion ? (
              // Static glyph for reduced-motion users. Loader2 is still
              // a recognizable "in flight" affordance without animation,
              // so AT users see SOMETHING change while waiting.
              <Loader2 className="size-4" aria-hidden />
            ) : (
              <SendHorizontal className={cn("size-4", isLoading && "animate-pulse")} />
            )}
          </Button>
        </div>
      </div>

    </div>
  );
}
