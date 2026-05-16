'use client';

import { useEffect, useState } from 'react';
import { Check, FileText, GitBranch, Layers, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';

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

const PHASE_MS = 3200;
const TYPING_TEXT = "We are cooking right now...";

// Declared outside the main component to prevent remounting
const SpinningLoader = ((props: any) => (
  <Loader2 {...props} className={`${props.className || ''} animate-spin`} />
)) as any;

export function BlueprintLoadingSkeleton() {
  const [active, setActive] = useState(0);
  const [typedText, setTypedText] = useState('');

  // Handle phase progression
  useEffect(() => {
    const id = window.setInterval(() => {
      setActive((p) => (p < PIPELINE_STEPS.length - 1 ? p + 1 : p));
    }, PHASE_MS);
    return () => window.clearInterval(id);
  }, []);

  // Handle repeating typing effect
  useEffect(() => {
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
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div
        className="flex flex-col items-center justify-center gap-4 w-full"
        aria-label="Blueprint generation progress"
      >
        {PIPELINE_STEPS.map((step, i) => {
          const isDone = i < active;
          const isCurrent = i === active;

          const cardType = isCurrent ? "step-loader" : "step-loader-off";

          // Assign the stable component reference directly
          let ActiveIcon = step.icon;
          if (isDone) ActiveIcon = Check;
          if (isCurrent) ActiveIcon = SpinningLoader;

          return (
            <motion.div
              key={step.title}
              layout
              initial={{ width: 340 }}
              animate={{ width: isCurrent ? 400 : 340 }}
              transition={{ type: "spring", bounce: 0.25, duration: 0.6 }}
              className="flex justify-center"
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

      <div className="mt-8 min-h-[24px] flex items-center justify-center">
        <p className="text-center text-sm text-muted-foreground" aria-live="polite">
          {typedText}
        </p>
      </div>
    </div>
  );
}