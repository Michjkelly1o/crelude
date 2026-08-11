'use client';

/**
 * "Was this article helpful?" thumbs up/down feedback widget.
 *
 * Posted to /api/help/feedback → inserts one row in `article_feedback`
 * table (Supabase). Fully anonymous by default — no login required.
 *
 * UX:
 *   1. Two buttons (👍 / 👎) with matching hover treatment
 *   2. On click → POST + optimistic UI flip to "Thanks for your feedback!"
 *   3. Session-scoped dedup via localStorage flag ("already voted") so
 *      the same person opening the article again sees the confirmation
 *      state, not a fresh set of buttons. Server-side dedup by IP hash
 *      is the real gate — this is polish.
 *
 * Rate limit: shared 20/min IP bucket applies. Repeat clicks by the
 * same user return { ok: true, deduped: true } → same UX as first vote.
 */
import { useEffect, useState } from 'react';
import { ThumbsUp, ThumbsDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { actionToast } from '@/components/ui/alert-banner';
import * as Sentry from '@sentry/nextjs';

interface WasThisHelpfulProps {
  articleSlug: string;
}

/** Session-scoped state — reset per browser, tolerates SSR. */
type SubmittedState = 'unsubmitted' | 'submitting' | 'thanks';

function readLocalFlag(articleSlug: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(`help-feedback:${articleSlug}`) === '1';
  } catch {
    return false;
  }
}

function writeLocalFlag(articleSlug: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`help-feedback:${articleSlug}`, '1');
  } catch {
    /* localStorage unavailable — flow still works, just no dedup */
  }
}

export function WasThisHelpful({ articleSlug }: WasThisHelpfulProps) {
  const [state, setState] = useState<SubmittedState>('unsubmitted');

  // Rehydrate the "already voted" state on mount so revisits show
  // the confirmation instead of a fresh vote UI. useEffect so SSR
  // always renders the fresh state (avoids hydration mismatch).
  useEffect(() => {
    if (readLocalFlag(articleSlug)) setState('thanks');
  }, [articleSlug]);

  const submit = async (helpful: boolean) => {
    if (state !== 'unsubmitted') return;
    setState('submitting');
    try {
      const res = await fetch('/api/help/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ articleSlug, helpful }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? `HTTP ${res.status}`);
      }
      writeLocalFlag(articleSlug);
      setState('thanks');
    } catch (err) {
      Sentry.captureException(err);
      const msg = err instanceof Error ? err.message : 'Could not send feedback';
      actionToast.error(msg);
      // Allow retry — flip back to unsubmitted so buttons re-enable.
      setState('unsubmitted');
    }
  };

  return (
    <section
      aria-labelledby="feedback-heading"
      className="rounded-[16px] border border-border bg-secondary/20 p-5"
    >
      {state === 'thanks' ? (
        <div className="flex items-center gap-3 text-sm text-foreground">
          <Check className="size-4 shrink-0 text-status-success-text" />
          <span>Thanks for your feedback — it helps us improve these docs.</span>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 id="feedback-heading" className="text-sm font-medium text-foreground">
            Was this article helpful?
          </h3>
          <div className="flex items-center gap-2">
            <FeedbackButton
              icon={<ThumbsUp className="size-3.5" />}
              label="Yes"
              onClick={() => submit(true)}
              disabled={state !== 'unsubmitted'}
            />
            <FeedbackButton
              icon={<ThumbsDown className="size-3.5" />}
              label="No"
              onClick={() => submit(false)}
              disabled={state !== 'unsubmitted'}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function FeedbackButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-card px-3 py-1.5 text-sm text-foreground transition-colors',
        'hover:bg-secondary hover:border-foreground/20',
        'disabled:cursor-not-allowed disabled:opacity-60',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
      )}
      aria-label={`Rate article: ${label}`}
    >
      {icon}
      {label}
    </button>
  );
}
