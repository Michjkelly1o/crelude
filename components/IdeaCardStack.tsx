'use client';

// Animated stacked card deck for the "Try these ideas" section.
// Shows one idea card on top with two peeking behind it for depth; a divider
// sits above it whose centre is an "Another idea" link button that cycles the
// front card off and reveals the next idea, with a fresh card at the back.

import { useMemo, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { ExampleCard } from '@/components/ExampleCard';
import { EXAMPLE_IDEAS, pickRandomIdeas, type ExampleIdea } from '@/lib/example-ideas';

/**
 * Tracks "have we hydrated on the client yet?" without triggering a
 * setState-in-effect (the React anti-pattern lint catches). On the server
 * the snapshot is `false`; the very first client render returns `true`
 * via `useSyncExternalStore`'s own commit cycle. Net result is the same
 * "SSR-safe placeholder → client-randomized content" two-pass render
 * the audit calls out, but without the cascading-render cost.
 */
function useHasHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/** Cards rendered for the stacked-depth effect: front + 2 peeking behind. */
const VISIBLE = 3;

/** Per-depth transform — index 0 = front, 1 = mid, 2 = back.
 * Mobile uses smaller y offsets to keep the peeking cards contained. */
const POSITIONS = [
  { y: 0, scale: 1 },
  { y: -12, scale: 0.96 },
  { y: -24, scale: 0.93 },
];

interface IdeaCardStackProps {
  /** Called when the front card is clicked — loads the idea into the form. */
  onPick: (idea: ExampleIdea) => void;
  disabled?: boolean;
}

export function IdeaCardStack({ onPick, disabled }: IdeaCardStackProps) {
  // SSR + first client render: deterministic order. After hydration, the
  // memo recomputes once with a shuffled pool — no `setState` in effect,
  // no cascading render. Same UX as before; no warning.
  const hasHydrated = useHasHydrated();
  const pool = useMemo<ExampleIdea[]>(
    () =>
      hasHydrated
        ? pickRandomIdeas(EXAMPLE_IDEAS, EXAMPLE_IDEAS.length)
        : [...EXAMPLE_IDEAS],
    [hasHydrated],
  );
  const [cursor, setCursor] = useState(0);

  // The VISIBLE cards. Key = absolute sequence index, so on each advance
  // AnimatePresence sees the front card leave and a new back card enter.
  const visible = useMemo(
    () =>
      Array.from({ length: VISIBLE }, (_, offset) => {
        const seq = cursor + offset;
        return { key: seq, idea: pool[seq % pool.length] };
      }),
    [pool, cursor]
  );

  return (
    <div className="flex w-full max-w-[640px] flex-col items-center gap-4 lg:gap-0">
      {/* Divider whose centre is the "Another idea" link — cycles the stack. */}
      <Divider className="w-full">
        <Button
          hierarchy="Link color"
          size="sm"
          onClick={() => setCursor((c) => c + 1)}
          disabled={disabled}
        >
          Click to change idea
        </Button>
      </Divider>

      {/* Card stack — sits flush below the divider. */}
      {/* Mobile: smaller height + narrower; Desktop: original 380px */}
      <div className="relative h-[110px] sm:h-[144px] w-full max-w-[320px] sm:max-w-[380px]">
        <AnimatePresence initial={false}>
          {visible.map(({ key, idea }, offset) => {
            const pos = POSITIONS[offset] ?? POSITIONS[VISIBLE - 1];
            const isFront = offset === 0;
            return (
              <motion.div
                key={key}
                initial={{ y: -72, scale: 0.9, opacity: 0 }}
                animate={{ y: pos.y, scale: pos.scale, opacity: 1 }}
                exit={{ y: 24, opacity: 0 }}
                transition={{ type: 'spring', duration: 0.55, bounce: 0.12 }}
                style={{
                  zIndex: VISIBLE - offset,
                  left: '50%',
                  x: '-50%',
                  bottom: 0,
                  transformOrigin: 'bottom center',
                }}
                className={cn('absolute w-full', !isFront && 'pointer-events-none')}
              >
                <ExampleCard
                  icon={idea.icon}
                  title={idea.title}
                  description={idea.description}
                  type="example-card"
                  onClick={isFront ? () => onPick(idea) : undefined}
                  disabled={isFront ? disabled : undefined}
                  className="w-full"
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
