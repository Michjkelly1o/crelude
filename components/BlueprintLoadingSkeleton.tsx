'use client';

import { useEffect, useState } from 'react';
import { Check, FileText, GitBranch, Layers, Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Matches the split pipeline: Step A (plan) → B (narrative) → C (graph). */
const PIPELINE_STEPS = [
  {
    title: 'Planning the stack',
    caption: 'Validating scope and locking tools',
    icon: Layers,
  },
  {
    title: 'Writing the report',
    caption: 'Metrics and narrative sections',
    icon: FileText,
  },
  {
    title: 'Mapping the workflow',
    caption: 'Workflow nodes and data flow',
    icon: GitBranch,
  },
] as const;

const PHASE_MS = 3200;

export function BlueprintLoadingSkeleton() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActive((p) => (p < PIPELINE_STEPS.length - 1 ? p + 1 : p));
    }, PHASE_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-10 px-6 py-12">
      <ol
        className="flex w-full max-w-md flex-col gap-3"
        aria-label="Blueprint generation progress"
      >
        {PIPELINE_STEPS.map((step, i) => {
          const Icon = step.icon;
          const done = i < active;
          const current = i === active;
          return (
            <li
              key={step.title}
              aria-current={current ? 'step' : undefined}
              className={cn(
                'flex items-start gap-3 rounded-lg border p-3 transition-colors',
                current && 'border-primary/40 bg-primary/5',
                done && 'border-border/70',
                !current && !done && 'border-border/40 opacity-60'
              )}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-background">
                {done ? (
                  <Check className="h-4 w-4 text-primary" strokeWidth={2.5} />
                ) : current ? (
                  <Loader2
                    className="h-4 w-4 animate-spin text-primary"
                    aria-hidden
                  />
                ) : (
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug text-foreground">
                  {step.title}
                </p>
                <p className="text-xs text-muted-foreground">{step.caption}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-center text-sm text-muted-foreground" aria-live="polite">
        {PIPELINE_STEPS[active].title}…
      </p>
    </div>
  );
}
