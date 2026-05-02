'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  Zap,
  Bot,
  Receipt,
  MessageCircle,
  Palette,
  Code2,
  Wrench,
  Rocket,
  Calendar,
  Rss,
  Mail,
  Wallet,
  Gauge,
  Users,
  Sparkles,
  Check,
  ChevronDown,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { LiquidMetalButton } from '@/components/ui/liquid-metal-button';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { BlueprintFormValues } from '@/lib/types';

/** Fisher–Yates shuffle — copy so we never mutate the source pool */
function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Icon tile: uses semantic primary tokens so light/dark stay readable */
const EXAMPLE_ICON_BOX =
  'bg-primary/10 text-primary dark:bg-primary/15';

const EXAMPLE_POOL = [
  {
    icon: Bot,
    color: EXAMPLE_ICON_BOX,
    title: 'AI Content Calendar',
    description: 'AI-powered content calendar for Instagram',
    values: {
      inputText:
        'I want to build an AI-powered content calendar for Instagram. Users enter their niche and brand voice, and the app generates a 30-day content plan with post ideas, captions, and hashtags using AI.',
      comfortLevel: 'visual' as const,
      primaryGoal: 'saas' as const,
    },
  },
  {
    icon: Receipt,
    color: EXAMPLE_ICON_BOX,
    title: 'Invoice Reminder',
    description: 'Automated invoice reminder system',
    values: {
      inputText:
        'Build an automated invoice reminder system. When a client invoice is overdue, automatically send escalating email reminders at 1 day, 3 days, and 7 days overdue, and log all actions.',
      comfortLevel: 'scripter' as const,
      primaryGoal: 'personal' as const,
    },
  },
  {
    icon: MessageCircle,
    color: EXAMPLE_ICON_BOX,
    title: 'Feedback Analyzer',
    description: 'Customer feedback analyzer with sentiment AI',
    values: {
      inputText:
        'Create a customer feedback analyzer. Users paste in customer reviews or survey responses, and the app uses AI to categorize sentiment, extract key themes, and generate an actionable summary report.',
      comfortLevel: 'scripter' as const,
      primaryGoal: 'saas' as const,
    },
  },
  {
    icon: Calendar,
    color: EXAMPLE_ICON_BOX,
    title: 'Coach Booking',
    description: 'Scheduling and reminders for 1:1 sessions',
    values: {
      inputText:
        'I need a simple booking app for coaches: clients pick available slots from my calendar, pay a deposit via Stripe, and get email and SMS reminders before the session.',
      comfortLevel: 'visual' as const,
      primaryGoal: 'saas' as const,
    },
  },
  {
    icon: Rss,
    color: EXAMPLE_ICON_BOX,
    title: 'RSS Digest',
    description: 'Weekly newsletter from favorite feeds',
    values: {
      inputText:
        'Build a personal tool that subscribes to RSS feeds I choose, uses AI to summarize new posts weekly, and emails me a single digest every Monday morning.',
      comfortLevel: 'scripter' as const,
      primaryGoal: 'personal' as const,
    },
  },
  {
    icon: Mail,
    color: EXAMPLE_ICON_BOX,
    title: 'Waitlist Page',
    description: 'Email capture and referral leaderboard',
    values: {
      inputText:
        'Create a waitlist landing page for my upcoming product: email signup, double opt-in, referral links that bump your position on a public leaderboard, and admin export to CSV.',
      comfortLevel: 'visual' as const,
      primaryGoal: 'saas' as const,
    },
  },
  {
    icon: Wallet,
    color: EXAMPLE_ICON_BOX,
    title: 'Freelance Expenses',
    description: 'Receipt photos to categorized ledger',
    values: {
      inputText:
        'I want an expense tracker for freelancers: upload receipt photos, use AI to extract amount and vendor, categorize for taxes, and show monthly totals and export for my accountant.',
      comfortLevel: 'scripter' as const,
      primaryGoal: 'personal' as const,
    },
  },
  {
    icon: Gauge,
    color: EXAMPLE_ICON_BOX,
    title: 'API Rate Limiter',
    description: 'Protect your micro-SaaS API',
    values: {
      inputText:
        'Design a rate limiting layer for my SaaS API: per API key limits, burst allowance, Redis-backed counters, and a dashboard showing usage per customer.',
      comfortLevel: 'scripter' as const,
      primaryGoal: 'saas' as const,
    },
  },
  {
    icon: Users,
    color: EXAMPLE_ICON_BOX,
    title: 'Team Standup Bot',
    description: 'Async daily updates in Slack',
    values: {
      inputText:
        'Build a Slack bot for async standups: each morning it asks team members what they did yesterday and today, rolls up answers into a channel summary, and nags missing responses.',
      comfortLevel: 'visual' as const,
      primaryGoal: 'personal' as const,
    },
  },
  {
    icon: Sparkles,
    color: EXAMPLE_ICON_BOX,
    title: 'Prompt Library',
    description: 'Save and version AI prompts',
    values: {
      inputText:
        'I want a small internal web app to save GPT prompts with tags, version history, and one-click copy; teammates can fork and improve prompts with simple permissions.',
      comfortLevel: 'scripter' as const,
      primaryGoal: 'saas' as const,
    },
  },
] as const;

const EXAMPLES_SHOWN = 3;

const COMFORT_OPTIONS = [
  { value: 'visual' as const, label: 'Visual / No-Code', Icon: Palette },
  { value: 'scripter' as const, label: 'Scripter / Low-Code', Icon: Code2 },
];

const GOAL_OPTIONS = [
  { value: 'personal' as const, label: 'Personal tool', Icon: Wrench },
  { value: 'saas' as const, label: 'Scalable SaaS', Icon: Rocket },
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

interface InputFormProps {
  onSubmit: (values: BlueprintFormValues) => void;
  initialValues?: BlueprintFormValues;
  isLoading?: boolean;
}

export function InputForm({ onSubmit, initialValues, isLoading = false }: InputFormProps) {
  const [inputText, setInputText] = useState(initialValues?.inputText ?? '');
  const [comfortLevel, setComfortLevel] = useState<'visual' | 'scripter'>(
    initialValues?.comfortLevel ?? 'visual'
  );
  const [primaryGoal, setPrimaryGoal] = useState<'personal' | 'saas'>(
    initialValues?.primaryGoal ?? 'personal'
  );
  const [displayExamples] = useState(() => shuffle(EXAMPLE_POOL).slice(0, EXAMPLES_SHOWN));

  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: 72,
    maxHeight: 320,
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

  const comfort = COMFORT_OPTIONS.find((o) => o.value === comfortLevel)!;
  const goal = GOAL_OPTIONS.find((o) => o.value === primaryGoal)!;
  const ComfortIcon = comfort.Icon;
  const GoalIcon = goal.Icon;

  function submit() {
    if (!inputText.trim() || isLoading) return;
    onSubmit({ inputText: inputText.trim(), comfortLevel, primaryGoal });
  }

  function fillExample(values: BlueprintFormValues) {
    setInputText(values.inputText);
    setComfortLevel(values.comfortLevel);
    setPrimaryGoal(values.primaryGoal);
    requestAnimationFrame(() => {
      adjustHeight();
      textareaRef.current?.focus();
    });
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

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-12">
      <div className="fade-in flex w-full max-w-2xl flex-col gap-8">
        <div className="text-center">
          <h1
            className="font-heading text-3xl text-foreground sm:text-5xl"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            What workflow should we breakdown?
          </h1>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">
            Describe your project idea and get a complete technical blueprint in seconds.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="w-full rounded-2xl border border-border bg-muted/50 p-1 dark:bg-muted/25">
            <div className="relative flex flex-col">
              <div className="max-h-[400px] overflow-y-auto">
                <Textarea
                  id="blueprint-prompt"
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    adjustHeight();
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder='Describe your project… e.g. "A SaaS that uploads a CSV and returns an AI analysis report"'
                  disabled={isLoading}
                  ref={textareaRef}
                  className={cn(
                    'min-h-[72px] w-full resize-none rounded-xl rounded-b-none border-0 bg-background px-4 py-3 text-sm',
                    'text-foreground placeholder:text-muted-foreground',
                    'focus-visible:ring-0 focus-visible:ring-offset-0'
                  )}
                />
              </div>

              <div
                className={cn(
                  'relative flex h-auto min-h-14 flex-wrap items-center gap-2 rounded-b-xl bg-background px-2 py-2 sm:h-14 sm:flex-nowrap sm:justify-between sm:px-3 dark:bg-muted/70'
                )}
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 sm:gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      type="button"
                      disabled={isLoading}
                      aria-label="Technical comfort"
                      className={cn(
                        'inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs outline-none',
                        'text-foreground hover:bg-muted',
                        'focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-0',
                        'disabled:pointer-events-none disabled:opacity-50'
                      )}
                    >
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={comfortLevel}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.12 }}
                          className="flex max-w-[11rem] items-center gap-1 truncate sm:max-w-none"
                        >
                          <ComfortIcon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          <span className="truncate">{comfort.label}</span>
                          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
                        </motion.span>
                      </AnimatePresence>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="min-w-[12rem] border-border bg-popover"
                    >
                      {COMFORT_OPTIONS.map((opt) => {
                        const OptIcon = opt.Icon;
                        return (
                          <DropdownMenuItem
                            key={opt.value}
                            className="gap-2"
                            onClick={() => setComfortLevel(opt.value)}
                          >
                            <OptIcon className="h-4 w-4 opacity-80" />
                            <span className="flex-1">{opt.label}</span>
                            {comfortLevel === opt.value ? (
                              <Check className="h-4 w-4 text-primary" />
                            ) : null}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <div className="hidden h-4 w-px shrink-0 bg-border sm:block" />

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      type="button"
                      disabled={isLoading}
                      aria-label="Primary goal"
                      className={cn(
                        'inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs outline-none',
                        'text-foreground hover:bg-muted',
                        'focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-0',
                        'disabled:pointer-events-none disabled:opacity-50'
                      )}
                    >
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={primaryGoal}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.12 }}
                          className="flex max-w-[11rem] items-center gap-1 truncate sm:max-w-none"
                        >
                          <GoalIcon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          <span className="truncate">{goal.label}</span>
                          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
                        </motion.span>
                      </AnimatePresence>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="min-w-[12rem] border-border bg-popover"
                    >
                      {GOAL_OPTIONS.map((opt) => {
                        const OptIcon = opt.Icon;
                        return (
                          <DropdownMenuItem
                            key={opt.value}
                            className="gap-2"
                            onClick={() => setPrimaryGoal(opt.value)}
                          >
                            <OptIcon className="h-4 w-4 opacity-80" />
                            <span className="flex-1">{opt.label}</span>
                            {primaryGoal === opt.value ? (
                              <Check className="h-4 w-4 text-primary" />
                            ) : null}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <LiquidMetalButton
                  type="submit"
                  disabled={!inputText.trim() || isLoading}
                  className={cn(
                    'h-9 shrink-0 gap-1.5 rounded-lg font-semibold cursor-pointer',
                    'sm:ml-auto'
                  )}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden />
                  <span className="text-[13px] leading-none">
                    {isLoading ? 'Generating' : 'Generate'}
                  </span>
                </LiquidMetalButton>
              </div>
            </div>
          </div>
        </form>

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium text-muted-foreground">Try an example</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {displayExamples.map((example) => {
              const Icon = example.icon;
              return (
                <button
                  key={example.title}
                  type="button"
                  onClick={() => fillExample(example.values)}
                  disabled={isLoading}
                  className={cn(
                    'group flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3.5 text-left',
                    'transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-muted/50 hover:shadow-sm',
                    'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0'
                  )}
                >
                  <div
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                      example.color
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-tight text-foreground transition-colors group-hover:text-primary">
                      {example.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                      {example.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
