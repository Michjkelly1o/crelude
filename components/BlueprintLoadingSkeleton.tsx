'use client';

import { forwardRef, useEffect, useState, type ComponentProps } from 'react';
import { Check, FileText, GitBranch, Layers, Loader2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import { ExampleCard } from './ExampleCard';

const PIPELINE_STEPS = [
  {
    title: 'Planning the stack',
    caption: '',
    icon: Layers,
  },
  {
    title: 'Writing the report',
    caption: '',
    icon: FileText,
  },
  {
    title: 'Mapping the workflow',
    caption: '',
    icon: GitBranch,
  },
] as const;

const TYPING_TEXT = "We are cooking right now...";

// Declared outside the main component to prevent remounting.
// Uses forwardRef + the same LucideProps shape as `Loader2` so it can be
// assigned to `ActiveIcon` (which is `step.icon`, a Lucide component).
type SpinningLoaderProps = ComponentProps<typeof Loader2>;
const SpinningLoader = forwardRef<SVGSVGElement, SpinningLoaderProps>(
  (props, ref) => (
    <Loader2 ref={ref} {...props} className={`${props.className || ''} animate-spin`} />
  ),
);
SpinningLoader.displayName = 'SpinningLoader';

export interface BlueprintLoadingSkeletonProps {
  /**
   * Honest pipeline progress driven by SSE events from `/api/generate`:
   *   0 = Step A (Planning the stack)  is running
   *   1 = Step B (Writing the report)  is running
   *   2 = Step C (Mapping the workflow) is running
   *   3 = all three done (brief check-all state before the result view replaces this)
   *
   * Used to be a cosmetic 3.2-second interval that walked the cards
   * regardless of what the server was doing; replaced by a real-progress
   * prop so a fast generation no longer parks on "Mapping the workflow"
   * for 40 seconds and a slow generation no longer flashes through all
   * three cards in 9.6s while Step A is still running. Pass 0 for the
   * initial value; SSE bumps it as the server reports each step.
   */
  activeStep?: number;
}

export function BlueprintLoadingSkeleton({ activeStep = 0 }: BlueprintLoadingSkeletonProps) {
  const active = activeStep;
  // Audit § 2.12 — honor OS-level reduce-motion. The spinning loader is
  // rendered via Tailwind's `animate-spin` which our global CSS already
  // zeroes out under `@media (prefers-reduced-motion: reduce)`, but the
  // typewriter-style "We are cooking…" interval below would still
  // animate without this guard. Short-circuit to the final string and
  // skip the 100ms interval entirely for sensitive users.
  const reducedMotion = useReducedMotion();
  const [typedText, setTypedText] = useState('');

  // Audit § 2.16 — soft "still working" indicator. If a single step
  // takes longer than `STALL_THRESHOLD_MS`, surface a non-blocking note
  // so the user knows the app isn't frozen. The hard 120s client
  // timeout (round-1 § 2.3) is the failsafe; this is purely visual
  // reassurance for slower-than-usual runs.
  const STALL_THRESHOLD_MS = 45_000;
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    if (active >= 3) return; // all-done state
    const t = setTimeout(() => setStalled(true), STALL_THRESHOLD_MS);
    return () => clearTimeout(t);
  }, [active]);

  // Handle repeating typing effect
  useEffect(() => {
    if (reducedMotion) {
      setTypedText(TYPING_TEXT);
      return;
    }
    let i = 0;
    let isWaiting = false;

    const typingInterval = setInterval(() => {
      if (isWaiting) return;

      if (i < TYPING_TEXT.length) {
        setTypedText(TYPING_TEXT.slice(0, i + 1));
        i++;
      } else {
        // Trigger a pause when the sentence is fully typed
        isWaiting = true;
        setTimeout(() => {
          i = 0;
          setTypedText('');
          isWaiting = false;
        }, 1500); // 1.5 seconds delay before restarting
      }
    }, 100); // Typing speed

    return () => clearInterval(typingInterval);
  }, [reducedMotion]);

  return (
    <div className="flex flex-col items-center justify-center gap-0 px-5 lg:px-6 py-12 w-full">
      <div
        className="flex flex-col items-center justify-center gap-4 w-full"
        aria-label="Blueprint generation progress"
      >
        {PIPELINE_STEPS.map((step, i) => {
          const isDone = i < active;
          const isCurrent = i === active;

          const cardType = isCurrent ? "step-loader" : "step-loader-off";

          let ActiveIcon = step.icon;
          if (isDone) ActiveIcon = Check;
          if (isCurrent) ActiveIcon = SpinningLoader;

          return (
            <motion.div
              key={step.title}
              layout
              // Mobile: full-width up to max-w; Desktop: fixed 340/400px
              initial={{ maxWidth: 340 }}
              animate={{ maxWidth: isCurrent ? 400 : 340 }}
              transition={{ type: "spring", bounce: 0.25, duration: 0.6 }}
              className="flex justify-center w-full"
            >
              <ExampleCard
                title={step.title}
                description={step.caption}
                icon={ActiveIcon}
                type={cardType}
                className="!w-full"
              />
            </motion.div>
          );
        })}
      </div>

      <div className="mt-8 min-h-[24px] flex flex-col items-center justify-center gap-1">
        <p className="text-center text-sm text-muted-foreground" aria-live="polite">
          {typedText}
        </p>
        {stalled ? (
          <p
            className="text-center text-xs text-muted-foreground/80"
            aria-live="polite"
          >
            This step is taking a bit longer than usual — still working…
          </p>
        ) : null}
      </div>
    </div>
  );
}