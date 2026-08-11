'use client';

/**
 * Dev-only floating-action-button + modal for AI configuration.
 *
 * Replaces the previous in-PromptInput dropdown block so the dev knobs
 * are accessible from EVERY page (home, result, version preview) — not
 * just when the prompt input is mounted. The "everywhere" reach is what
 * lets the dev test each feature (AI Prompts, DB Schema, ADR, n8n
 * Scaffold) with a DIFFERENT model + reasoning effort by switching the
 * picks between feature clicks.
 *
 * Caveats the dev should know (also called out in the modal copy):
 *   - Feature results are CACHED per blueprint/version. Switching models
 *     applies to features/tools that haven't been generated yet on the
 *     current blueprint. Re-clicking a feature that already loaded
 *     returns its cached result regardless of the current pick.
 *   - To force a re-fetch with a different model, generate a new
 *     blueprint or refresh the page.
 *
 * Production safety:
 *   - The entire component tree is gated by `process.env.NODE_ENV ===
 *     'development'`. Next.js inlines that constant at build time so
 *     production bundles tree-shake the button + modal + options table
 *     + state down to a no-op `null`. There is no paying-user UI to
 *     accidentally expose.
 *   - The localStorage helpers (`getDevAiModel` / `getDevAiReasoningEffort`)
 *     are no-ops in production too, so even if this component were
 *     somehow mounted in prod (it can't be — see above), reading state
 *     would return undefined and clicking the button would do nothing.
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Settings2, X } from 'lucide-react';
import {
  BACKDROP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';
import { cn } from '@/lib/utils';
import {
  getDevAiModel,
  setDevAiModel as persistDevAiModel,
} from '@/lib/dev-ai-model';
import {
  getDevAiReasoningEffort,
  setDevAiReasoningEffort as persistDevAiReasoningEffort,
} from '@/lib/dev-ai-reasoning-effort';
import type { AIReasoningEffort } from '@/lib/ai';

/**
 * Allow-list type guard for `AIReasoningEffort`. Mirrors the one
 * inside `lib/dev-ai-reasoning-effort.ts` so this component never
 * passes a structurally-bad string to `persistDevAiReasoningEffort`
 * via an unchecked cast. (The helper itself ALSO validates, but
 * doing it here keeps the type cast honest and surfaces a single
 * source of truth for valid tiers.)
 */
const VALID_REASONING_EFFORTS: ReadonlySet<AIReasoningEffort> =
  new Set<AIReasoningEffort>(['minimal', 'low', 'medium', 'high']);

function isValidReasoningEffort(value: string): value is AIReasoningEffort {
  return VALID_REASONING_EFFORTS.has(value as AIReasoningEffort);
}

// ─────────────────────────────────────────────────────────────────────
// Model options + ratings — moved from PromptInput.
//
// Ratings (1–5) are calibrated against THIS app's specific workload —
// strict JSON schemas, heavy Step B (8K output, 6+ required fields),
// architectural-reasoning prompts. They are NOT general-purpose model
// rankings; a model rated 2/5 for "promptHandling" here could still be
// a great model for chat, just not for this codebase's pipeline.
//
//   speed          — wall-clock latency per generation (5 = fast)
//   quality        — depth + polish of architectural decisions (5 = best)
//   promptHandling — ability to handle complex / ambiguous prompts (5 = best)
//   reliability    — strict-JSON-schema first-try success rate (5 = ~99%+)
//   cost           — estimated per-generation cost for a FULL-USE
//                    blueprint (pipeline + DB Schema + AI Prompts + ADR
//                    × 3 tool clicks + n8n Scaffold)
// ─────────────────────────────────────────────────────────────────────
type DevAiModelMeta = {
  value: string;
  label: string;
  cost: string | null;
  speed: 1 | 2 | 3 | 4 | 5 | null;
  quality: 1 | 2 | 3 | 4 | 5 | null;
  promptHandling: 1 | 2 | 3 | 4 | 5 | null;
  reliability: 1 | 2 | 3 | 4 | 5 | null;
  notes: string | null;
};

const DEV_AI_MODEL_OPTIONS: readonly DevAiModelMeta[] = [
  {
    value: '',
    label: 'Default (from .env)',
    cost: null,
    speed: null,
    quality: null,
    promptHandling: null,
    reliability: null,
    notes: null,
  },
  {
    value: 'openai/gpt-4o-mini',
    label: 'gpt-4o-mini · $0.024/gen',
    cost: '$0.024/gen',
    speed: 4,
    quality: 3,
    promptHandling: 3,
    reliability: 4,
    notes: 'Cheapest reliable choice. Older knowledge (Oct 2023). Solid for dev iteration.',
  },
  {
    value: 'openai/gpt-4.1-mini',
    label: 'gpt-4.1-mini · $0.064/gen',
    cost: '$0.064/gen',
    speed: 4,
    quality: 4,
    promptHandling: 4,
    reliability: 4,
    notes: 'Better quality than 4o-mini, similar speed. Solid mid-tier.',
  },
  {
    value: 'openai/gpt-5-mini',
    label: 'gpt-5-mini · $0.067/gen',
    cost: '$0.067/gen',
    speed: 4,
    quality: 4,
    promptHandling: 5,
    reliability: 5,
    notes: 'Reasoning levels unlock smarter tool selection. Great value for production.',
  },
  {
    value: 'openai/gpt-5.4-mini',
    label: 'gpt-5.4-mini · $0.161/gen',
    cost: '$0.161/gen',
    speed: 4,
    quality: 5,
    promptHandling: 5,
    reliability: 5,
    notes: 'Tuned for coding/subagents — best fit. Most current knowledge (Aug 2025).',
  },
  {
    value: 'openai/gpt-5-nano',
    label: 'gpt-5-nano · $0.013/gen',
    cost: '$0.013/gen',
    speed: 5,
    quality: 2,
    promptHandling: 2,
    reliability: 3,
    notes: 'Ultra-cheap + fast, but Step B often fails on complex prompts. Test before committing.',
  },
  {
    value: 'openai/gpt-5.4-nano',
    label: 'gpt-5.4-nano · $0.044/gen',
    cost: '$0.044/gen',
    speed: 5,
    quality: 3,
    promptHandling: 3,
    reliability: 4,
    notes: 'Best nano for this app. Still risky on edge-case prompts; verify with real examples.',
  },
  {
    value: 'deepseek/deepseek-v4-flash',
    label: 'deepseek-v4-flash · ~$0.044/gen',
    cost: '~$0.044/gen',
    speed: 1,
    quality: 3,
    promptHandling: 3,
    reliability: 2,
    notes:
      'Very slow (~120s+) and loose JSON mode causes frequent retries. Cheap input but the retries erase the savings. Not recommended.',
  },
];

/** Render a 5-segment rating bar. ▰ filled, ▱ empty. */
function ratingBar(value: 1 | 2 | 3 | 4 | 5 | null): string {
  if (value === null) return '';
  return '▰'.repeat(value) + '▱'.repeat(5 - value);
}

// ─────────────────────────────────────────────────────────────────────
// The component itself
// ─────────────────────────────────────────────────────────────────────

export function DevConfigButton() {
  // First gate: render absolutely nothing in production. Statically
  // tree-shaken — the rest of this file disappears from the prod bundle
  // because nothing else imports the inner pieces.
  if (process.env.NODE_ENV !== 'development') return null;
  // Escape hatch for clean screenshots: set NEXT_PUBLIC_HIDE_DEV_TOOLS=1 in
  // .env.local (then restart the dev server) to hide this button without
  // losing it. Unset it to bring the panel back.
  if (
    process.env.NEXT_PUBLIC_HIDE_DEV_TOOLS === '1' ||
    process.env.NEXT_PUBLIC_HIDE_DEV_TOOLS === 'true'
  ) {
    return null;
  }
  return <DevConfigButtonInner />;
}

function DevConfigButtonInner() {
  const [open, setOpen] = useState(false);
  // Lazy-init from localStorage so a page reload keeps the dev's picks.
  // Same pattern PromptInput previously used — the helpers internally
  // no-op for SSR and production, so this code is safe everywhere.
  const [devAiModel, setDevAiModelLocal] = useState<string>(
    () => getDevAiModel() ?? '',
  );
  const [devReasoningEffort, setDevReasoningEffortLocal] = useState<string>(
    () => getDevAiReasoningEffort() ?? '',
  );

  const setDevAiModel = (next: string) => {
    setDevAiModelLocal(next);
    persistDevAiModel(next);
  };
  const setDevReasoningEffort = (next: string) => {
    // Validate before casting. The dropdown's `<option value="...">`
    // values are static so the input should always be valid in
    // practice, but a stale value persisted from an older schema
    // could slip through (e.g. a future tier introduced and then
    // removed). `isValidReasoningEffort` is the same allow-list the
    // localStorage helper enforces — an unknown value clears the
    // override instead of writing garbage.
    setDevReasoningEffortLocal(next);
    if (next === '' || !isValidReasoningEffort(next)) {
      persistDevAiReasoningEffort(null);
      return;
    }
    persistDevAiReasoningEffort(next);
  };

  // Selected pick's meta — used for the stat bars block below the model
  // dropdown. Falls back to the first option (Default) when the stored
  // value is from an older catalog and no longer matches.
  const selectedMeta =
    DEV_AI_MODEL_OPTIONS.find((o) => o.value === devAiModel) ??
    DEV_AI_MODEL_OPTIONS[0];
  const hasStats = selectedMeta.speed !== null;

  // Reasoning effort is only honored by OpenAI reasoning-class models
  // (gpt-5 family + o-series). When a clearly non-reasoning model is
  // selected, grey out the dropdown + show a "won't apply" hint. The
  // empty selection means "env default" — we can't tell from the client
  // what env model is, so leave it visually active.
  const supportsReasoning =
    devAiModel === '' || /(^|\/)(gpt-5|o[134])/i.test(devAiModel);

  return (
    <>
      <FloatingButton onClick={() => setOpen(true)} />
      <DevConfigModal
        open={open}
        onClose={() => setOpen(false)}
        devAiModel={devAiModel}
        onDevAiModelChange={setDevAiModel}
        devReasoningEffort={devReasoningEffort}
        onDevReasoningEffortChange={setDevReasoningEffort}
        selectedMeta={selectedMeta}
        hasStats={hasStats}
        supportsReasoning={supportsReasoning}
      />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Floating button
// ─────────────────────────────────────────────────────────────────────

function FloatingButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Dev: AI model & reasoning effort"
      aria-label="Dev: AI model & reasoning effort"
      className={cn(
        // Fixed bottom-right, above almost everything. z-40 keeps it
        // BELOW the modal portal (z-50) so the modal can paint over it
        // without an awkward stack.
        'fixed bottom-4 right-4 z-40 group',
        'flex items-center justify-center size-12 rounded-full',
        'bg-foreground text-background',
        'shadow-[0px_8px_24px_-4px_rgba(10,13,18,0.18),0px_2px_4px_rgba(10,13,18,0.08)]',
        // Color/border feedback only — no scale transforms per the
        // project's no-scale-on-hover rule.
        'transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      <Settings2 className="size-5" aria-hidden />
      {/* Tiny corner dot — pure decoration that hints "this is a dev
          tool" so it doesn't get mistaken for a customer-facing FAB. */}
      <span
        className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-amber-400 ring-2 ring-background"
        aria-hidden
      />
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Modal
// ─────────────────────────────────────────────────────────────────────

interface DevConfigModalProps {
  open: boolean;
  onClose: () => void;
  devAiModel: string;
  onDevAiModelChange: (v: string) => void;
  devReasoningEffort: string;
  onDevReasoningEffortChange: (v: string) => void;
  selectedMeta: DevAiModelMeta;
  hasStats: boolean;
  supportsReasoning: boolean;
}

function DevConfigModal({
  open,
  onClose,
  devAiModel,
  onDevAiModelChange,
  devReasoningEffort,
  onDevReasoningEffortChange,
  selectedMeta,
  hasStats,
  supportsReasoning,
}: DevConfigModalProps) {
  const reduced = useReducedMotion();
  // Escape closes. Same pattern as ModalShell — local listener gated
  // on `open` so it's a no-op when the modal is closed.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Lock body scroll while open — prevents the page from jumping when
  // the dev opens this in the middle of a long blueprint view.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          aria-modal="true"
          role="dialog"
          aria-label="Dev AI configuration"
        >
          {/* Backdrop */}
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onClose}
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SUBTLE_FADE, reduced)}
          />

          {/* Card. Wider than ModalShell (520px) because we need room
              for the stats row + descriptive notes. Caps at viewport
              width minus margin for narrow screens. */}
          <motion.div
            className="relative z-10 bg-card flex flex-col overflow-clip rounded-[20px] shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.12),0px_8px_8px_-4px_rgba(10,13,18,0.04)] w-full max-w-[520px] mx-4 max-h-[calc(100vh-32px)]"
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SURFACE_SPRING, reduced)}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-border/60">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-2xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    DEV
                  </span>
                  <h2 className="text-base font-semibold text-foreground">
                    AI Model &amp; Reasoning
                  </h2>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Applies to every new LLM call across all features. Hidden in
                  production builds.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="shrink-0 flex items-center justify-center size-8 rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {/* Body */}
            <div className="flex flex-col gap-4 px-5 py-4 overflow-y-auto">
              {/* Model row */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="dev-ai-model"
                  className="text-xs font-medium text-foreground"
                >
                  Model
                </label>
                <div className="relative">
                  <select
                    id="dev-ai-model"
                    value={devAiModel}
                    onChange={(e) => onDevAiModelChange(e.target.value)}
                    className="w-full appearance-none text-sm font-mono bg-transparent border border-border rounded-md pl-3 pr-9 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                  >
                    {DEV_AI_MODEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="absolute right-3 top-1/2 -translate-y-1/2 size-4 pointer-events-none text-muted-foreground"
                    aria-hidden
                  />
                </div>
                {hasStats && (
                  <div className="flex flex-col gap-1.5 mt-1 px-2.5 py-2 rounded-md bg-secondary/50">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-2xs font-mono text-muted-foreground leading-relaxed">
                      <span title="Wall-clock latency per generation">
                        ⚡ Speed{' '}
                        <span className="text-foreground">
                          {ratingBar(selectedMeta.speed)}
                        </span>
                      </span>
                      <span title="Depth + polish of architectural decisions">
                        🎯 Quality{' '}
                        <span className="text-foreground">
                          {ratingBar(selectedMeta.quality)}
                        </span>
                      </span>
                      <span title="Ability to handle complex / ambiguous prompts">
                        💪 Prompts{' '}
                        <span className="text-foreground">
                          {ratingBar(selectedMeta.promptHandling)}
                        </span>
                      </span>
                      <span title="First-try strict-JSON-schema success rate">
                        🛡 Reliable{' '}
                        <span className="text-foreground">
                          {ratingBar(selectedMeta.reliability)}
                        </span>
                      </span>
                      {selectedMeta.cost && (
                        <span title="Estimated cost per blueprint generation">
                          💰{' '}
                          <span className="text-foreground">
                            {selectedMeta.cost}
                          </span>
                        </span>
                      )}
                    </div>
                    {selectedMeta.notes && (
                      <p className="text-2xs font-mono italic text-muted-foreground/80 leading-relaxed">
                        {selectedMeta.notes}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Reasoning effort row */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="dev-reasoning-effort"
                  className={cn(
                    'text-xs font-medium',
                    supportsReasoning
                      ? 'text-foreground'
                      : 'text-muted-foreground/60',
                  )}
                >
                  Reasoning effort
                  <span className="ml-1.5 text-2xs font-normal text-muted-foreground">
                    (gpt-5 family + o-series only)
                  </span>
                </label>
                <div className="relative">
                  <select
                    id="dev-reasoning-effort"
                    value={devReasoningEffort}
                    onChange={(e) =>
                      onDevReasoningEffortChange(e.target.value)
                    }
                    className={cn(
                      'w-full appearance-none text-sm font-mono bg-transparent border border-border rounded-md pl-3 pr-9 py-2 focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer',
                      supportsReasoning
                        ? 'text-foreground'
                        : 'text-muted-foreground/60',
                    )}
                  >
                    <option value="">Default (medium)</option>
                    <option value="minimal">
                      minimal · fastest, lowest quality
                    </option>
                    <option value="low">low · light reasoning</option>
                    <option value="medium">medium · balanced</option>
                    <option value="high">high · deepest, slowest</option>
                  </select>
                  <ChevronDown
                    className="absolute right-3 top-1/2 -translate-y-1/2 size-4 pointer-events-none text-muted-foreground"
                    aria-hidden
                  />
                </div>
                {!supportsReasoning && devReasoningEffort !== '' && (
                  <p className="text-2xs font-mono italic text-muted-foreground/70">
                    Will be ignored — selected model isn&rsquo;t reasoning-class.
                  </p>
                )}
              </div>

              {/* Cache caveat — explains why mid-session switching has
                  limited effect on already-generated features. Worth
                  saying out loud so the dev doesn't get confused when a
                  feature returns the same result after a model change. */}
              <div className="flex flex-col gap-1 px-3 py-2.5 rounded-md border border-border/60 bg-secondary/30">
                <p className="text-2xs font-mono font-medium text-foreground">
                  How this interacts with caching
                </p>
                <p className="text-2xs font-mono text-muted-foreground leading-relaxed">
                  These picks apply to <strong>new</strong> LLM calls only.
                  Re-clicking a feature you already loaded (AI Prompts, DB
                  Schema for a tool you viewed, etc.) returns the cached
                  result from the original model. To force a fresh call,
                  generate a new blueprint or refresh the page.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-border/60 bg-secondary/20">
              {/* Sibling link to the dev test-harness page. Same-tab
                  navigation so the modal closes naturally — opening
                  in a new tab would orphan a stale modal. */}
              <a
                href="/dev/test-harness"
                onClick={onClose}
                className="text-2xs font-mono text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1"
              >
                Open test harness →
              </a>
              <button
                type="button"
                onClick={onClose}
                className="text-sm font-medium px-3 py-1.5 rounded-md bg-foreground text-background transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Done
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : null;
}
