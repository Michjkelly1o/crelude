'use client';

import { Suspense, useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu } from 'lucide-react';
import { actionToast } from '@/components/ui/alert-banner';

import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileSidebar } from '@/components/layout/MobileSidebar';
import { PromptInput } from '@/components/PromptInput';
import { SignInPromptModal } from '@/components/ui/sign-in-prompt-modal';
import { IdeaCardStack } from '@/components/IdeaCardStack';
import { Typewriter } from '@/components/ui/typewriter';
import { GradientBackground } from '@/components/ui/gradient-background';
import { BlueprintLoadingSkeleton } from '@/components/BlueprintLoadingSkeleton';
import * as Sentry from '@sentry/nextjs';
import { readSseStream } from '@/lib/sse-client';
import { getDevAiModel } from '@/lib/dev-ai-model';
import { getDevAiReasoningEffort } from '@/lib/dev-ai-reasoning-effort';
import { ResultTabs } from '@/components/ResultTabs';
import { OutOfScopeCard } from '@/components/OutOfScopeCard';
import { WelcomeCard } from '@/components/ui/welcome-card';
import { useBlueprints } from '@/lib/hooks/useBlueprints';
import { useGenerationQuota } from '@/lib/hooks/useGenerationQuota';
import { HOME_DEEP_LINK_HINT_KEY } from '@/lib/deep-link';
import { GUARDRAIL_MESSAGES } from '@/lib/guardrails/messages';
import { buttonVariants, buttonInnerVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ExampleIdea } from '@/lib/example-ideas';
import type { Blueprint, BlueprintFormValues } from '@/lib/types';

type ViewState = 'home' | 'loading' | 'result' | 'rejected' | 'error';

type PendingGenerationState = {
  clientId: string;
  preview: string;
  values: BlueprintFormValues;
};

// `useSearchParams` requires a Suspense boundary in Next.js 16 — the default
// export below wraps this inner component so the page can still prerender.
function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    blueprints,
    isLoading: blueprintsLoading,
    add,
    star,
    rename,
    remove,
    refresh: refreshBlueprints,
  } = useBlueprints();
  const { user, isLoaded: isUserLoaded } = useUser();
  // WelcomeCard is shown exactly once, only to brand-new sign-ups (see effect below).
  const [showWelcomeCard, setShowWelcomeCard] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  /**
   * Sign-in prompt modal state (audit 2026-07-01, ChatGPT-style browse).
   *
   * Under the default-public auth model, anonymous visitors can reach the
   * home page and type a prompt — but only signed-in users can invoke
   * `/api/generate`. Rather than surface the raw 401 (which reads as "the
   * app is broken"), we intercept the submit BEFORE the fetch and open a
   * friendly modal that hands them to Clerk's sign-in with a redirect
   * back to `/`. The prompt they typed is NOT persisted across sign-in —
   * the modal states "you'll come back to this page," which is honest.
   */
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);

  /**
   * Deep-link hydration. When the user arrives at `/?b=<id>` from the Templates
   * page sidebar, we read the full Blueprint that the templates page stashed
   * in sessionStorage and use it to SEED our state synchronously, so the very
   * first render already shows the result view — no loading skeleton, no home
   * flash.
   *
   * NOTE: the initializer is PURE — no sessionStorage mutation. React's
   * StrictMode invokes lazy initializers twice in dev to check purity; if we
   * removed the hint inside the initializer, the second invocation would read
   * an empty bucket and return null, and React uses the second result. So we
   * leave the hint in place here and clean it up in a useEffect below.
   *
   * Cold loads (URL paste, page reload) have no hint → this returns null and
   * we fall through to the URL-driven `useEffect` further down.
   */
  const deepLinkId = searchParams.get('b');
  const [deepLinkSeed] = useState<Blueprint | null>(() => {
    if (typeof window === 'undefined') return null;
    if (!deepLinkId) return null;
    try {
      const raw = sessionStorage.getItem(HOME_DEEP_LINK_HINT_KEY);
      if (!raw) return null;
      const bp = JSON.parse(raw) as Blueprint;
      return bp?.id === deepLinkId ? bp : null;
    } catch {
      return null;
    }
  });

  // Clean up the hint AFTER first mount (outside the initializer so StrictMode's
  // double-invoke can't wipe it before our real read).
  useEffect(() => {
    if (!deepLinkSeed) return;
    try {
      sessionStorage.removeItem(HOME_DEEP_LINK_HINT_KEY);
    } catch {
      /* ignore — sessionStorage unavailable */
    }
  }, [deepLinkSeed]);

  const [view, setView] = useState<ViewState>(deepLinkSeed ? 'result' : 'home');
  const viewRef = useRef<ViewState>(view);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  /**
   * Decide whether the WelcomeCard appears. It is for new customers only:
   * the Clerk account must be freshly created (a returning sign-in has an
   * old `createdAt`), and it shows once per user — a localStorage "seen"
   * flag is set on first display so reloads / later visits don't repeat it.
   */
  useEffect(() => {
    if (!isUserLoaded || !user) return;

    const seenKey = `tba-welcome-seen:${user.id}`;
    let alreadySeen = false;
    try {
      alreadySeen = localStorage.getItem(seenKey) === '1';
    } catch {
      /* localStorage unavailable — fall through, treat as not seen */
    }
    if (alreadySeen) {
      setShowWelcomeCard(false);
      return;
    }

    // "New sign-up" = account created within the last 30 min. Generous window
    // to cover a slow email-code signup; the seen-flag handles show-once.
    const createdAtMs = user.createdAt ? new Date(user.createdAt).getTime() : 0;
    const isNewSignup = createdAtMs > 0 && Date.now() - createdAtMs < 30 * 60 * 1000;

    if (isNewSignup) {
      setShowWelcomeCard(true);
      try {
        localStorage.setItem(seenKey, '1');
      } catch {
        /* localStorage unavailable — card still shows this session */
      }
    } else {
      setShowWelcomeCard(false);
    }
  }, [isUserLoaded, user]);

  const [pendingGeneration, setPendingGeneration] = useState<PendingGenerationState | null>(null);
  const [currentBlueprint, setCurrentBlueprint] = useState<Blueprint | null>(deepLinkSeed);
  const [rejectionMessage, setRejectionMessage] = useState('');
  const [guardrailMessage, setGuardrailMessage] = useState('');
  /**
   * Tracks the LAST error code returned by `/api/generate` so the bouncer
   * card can show quota-aware titles ("Daily limit reached" / "Take a short
   * break") instead of the generic "Couldn't generate blueprint".
   */
  const [errorCode, setErrorCode] = useState<string | null>(null);
  /**
   * Audit § 3.x — captured at the moment we transition into the error
   * view so the OutOfScopeCard can render a truncated id for support.
   * `Sentry.lastEventId()` returns the most recent event captured in
   * this session, which lines up with the server/client logs we wrote
   * for 1.1/1.2/1.3/1.8.
   */
  const [errorTraceId, setErrorTraceId] = useState<string | null>(null);
  /**
   * Live pipeline progress driven by SSE events from `/api/generate`.
   * `0/1/2` = Step A/B/C is currently running; `3` = all steps complete
   * (briefly visible before the result view replaces the skeleton).
   * Resets to 0 on every new submission and on cancel. The
   * `BlueprintLoadingSkeleton` reads this prop to advance its
   * checkmarks; no more cosmetic 3.2s timer.
   */
  const [loadingStep, setLoadingStep] = useState(0);
  const { refresh: refreshQuota } = useGenerationQuota();
  const [formValues, setFormValues] = useState<BlueprintFormValues>({
    inputText: '',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  });
  /**
   * When set, the next /api/generate POST appends a new VERSION to this
   * existing blueprint instead of inserting a new top-level row. Cleared
   * after every submit (success or failure) so a follow-up "create from
   * scratch" doesn't accidentally regenerate the previous blueprint.
   */
  // Audit § 2.19 — sessionStorage-backed. sessionStorage is browser-tab
  // scoped (modern browsers spawn a fresh store per tab unless the tab
  // was duplicated), so the value can't leak across truly separate
  // tabs. It ALSO survives an accidental reload, so users don't lose
  // their "Edit & Regenerate" intent if they refresh by accident.
  const REGENERATE_ID_KEY = 'tba_regenerate_for_id_v1';
  const [regeneratingForId, setRegeneratingForId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage.getItem(REGENERATE_ID_KEY);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (regeneratingForId) {
        window.sessionStorage.setItem(REGENERATE_ID_KEY, regeneratingForId);
      } else {
        window.sessionStorage.removeItem(REGENERATE_ID_KEY);
      }
    } catch {
      /* private mode — best effort */
    }
  }, [regeneratingForId]);

  async function handleGenerate(values: BlueprintFormValues) {
    if (pendingGeneration) {
      actionToast.message('A blueprint is still generating. Wait for it to finish before starting another.');
      return;
    }

    // Anonymous-user gate (audit 2026-07-01). If Clerk has resolved and
    // the user isn't signed in, don't fire /api/generate — that would
    // 401 and surface a generic error. Capture the typed values so we
    // stay on this view, then open the sign-in prompt. Post-signin the
    // user lands back on `/` and can click Generate again with the
    // form pre-filled from the last submit attempt.
    if (isUserLoaded && !user) {
      setFormValues(values);
      setSignInPromptOpen(true);
      return;
    }

    setFormValues(values);
    const clientId = crypto.randomUUID();
    const trimmed = values.inputText.trim();
    const preview = trimmed.length > 96 ? `${trimmed.slice(0, 96)}…` : trimmed;
    setPendingGeneration({ clientId, preview, values });
    setLoadingStep(0);
    setView('loading');

    // Snapshot + clear the regenerate target up front. We carry it locally
    // so the eventual fetch sends the right id even if the user clicks
    // "New blueprint" mid-flight (which would otherwise clear it).
    const regenerateBlueprintId = regeneratingForId;
    setRegeneratingForId(null);

    // Client-side wall-clock guard for the whole SSE request (audit § 2.3).
    // Matches the server's `export const maxDuration = 300` — past that
    // point Vercel kills the function anyway. Without this guard, a server
    // that hangs after `step-start c` without ever emitting `result`/`error`
    // would leave the loading skeleton spinning indefinitely.
    //
    // BUMPED from 120s → 300s alongside the server's `maxDuration`
    // increase. DeepSeek's reasoner-tier latency on Step B alone can hit
    // 60-90s; total pipeline (A → B → C + post-processing) routinely
    // approaches 180-240s. The old 120s ceiling caused user-visible
    // SSE_CLIENT_TIMEOUT errors even though the server was still
    // generating successfully.
    //
    // Tripping `clientAbort` aborts the fetch AND cancels the SSE reader
    // (via the signal we forward into `readSseStream`). The 1.2 server-side
    // contract is the mirror image — when the browser's fetch aborts, the
    // route's `ReadableStream.cancel()` fires and the pipeline closes
    // silently, so paid LLM tokens stop accruing.
    const SSE_CLIENT_TIMEOUT_MS = 300_000;
    const clientAbort = new AbortController();
    const clientTimeoutHandle = setTimeout(
      () => clientAbort.abort(new DOMException('SSE_CLIENT_TIMEOUT', 'AbortError')),
      SSE_CLIENT_TIMEOUT_MS,
    );

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        // Accept BOTH so the route can downgrade to JSON for preflight
        // failures (IP rate limit, auth, body schema, etc.) while
        // streaming SSE for the actual pipeline run.
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        // Dev overrides come from localStorage (set by the floating
        // DevConfigButton, layout-mounted). Both helpers no-op in
        // production and the /api/generate route re-checks NODE_ENV
        // before honoring either field — so this branch is fully
        // dev-gated end-to-end.
        body: JSON.stringify({
          ...values,
          regenerateBlueprintId,
          ...(getDevAiModel() ? { _devAiModel: getDevAiModel() } : {}),
          ...(getDevAiReasoningEffort()
            ? { _devReasoningEffort: getDevAiReasoningEffort() }
            : {}),
        }),
        signal: clientAbort.signal,
      });

      const contentType = res.headers.get('content-type') ?? '';
      const isStream = contentType.includes('text/event-stream');

      // Preflight failures arrive as plain JSON (auth, quota, body
      // validation, provider-key check) — the route uses Response.json
      // for those. SSE only kicks in once we've committed to running
      // the LLM pipeline.
      if (!isStream) {
        const data: unknown = await res.json();
        if (!res.ok) {
          const payload = data as { error?: string; code?: string };
          const errMsg =
            typeof payload.error === 'string' && payload.error.length > 0
              ? payload.error
              : GUARDRAIL_MESSAGES.SERVER_ERROR;
          if (payload.code) {
            setPendingGeneration(null);
            setErrorCode(payload.code);
            // Audit § 3.x — snapshot Sentry's last event id at the moment
            // we transition into the error view. `?? null` keeps the
            // type narrow when no Sentry event was captured.
            setErrorTraceId(Sentry.lastEventId() ?? null);
            void refreshQuota();
            if (viewRef.current === 'loading') {
              setGuardrailMessage(errMsg);
              setView('error');
            } else {
              actionToast.error(errMsg);
            }
            return;
          }
          throw new Error(errMsg);
        }
        // 2xx + JSON is the legacy fallback path. The current server
        // only emits SSE on success, so this branch is dead in
        // practice — left for safety until the rollout settles.
        throw new Error('Unexpected JSON success response (expected SSE).');
      }

      // SSE path. Read events as they arrive and surface real progress
      // to the loading skeleton. The route emits exactly one terminal
      // event per request: `result` (success) or `error` (failure).
      let resultBlueprint: Blueprint | null = null;
      let errorPayload: { error: string; code: string } | null = null;

      await readSseStream(res.body, (ev) => {
        if (ev.event === 'progress') {
          try {
            const data = JSON.parse(ev.data) as {
              type: 'step-start' | 'step-done';
              step: 'a' | 'b' | 'c';
            };
            // Advance the skeleton on step-START so the user sees the
            // current step animating instead of waiting for it to
            // complete first. Step A=0, B=1, C=2.
            if (data.type === 'step-start') {
              const idx = data.step === 'a' ? 0 : data.step === 'b' ? 1 : 2;
              setLoadingStep(idx);
            } else if (data.type === 'step-done' && data.step === 'c') {
              // Step C done = pipeline complete; flip to "all checked"
              // briefly before the result view replaces the skeleton.
              setLoadingStep(3);
            }
          } catch {
            // Malformed progress event — skip; the user already sees
            // the current step animating, missing one tick is harmless.
          }
        } else if (ev.event === 'result') {
          try {
            resultBlueprint = JSON.parse(ev.data) as Blueprint;
          } catch (err) {
            errorPayload = {
              error: 'Result payload was malformed.',
              code: 'SERVER_ERROR',
            };
            console.error('[blueprint] failed to parse SSE result', err);
          }
        } else if (ev.event === 'error') {
          try {
            errorPayload = JSON.parse(ev.data) as { error: string; code: string };
          } catch {
            errorPayload = {
              error: GUARDRAIL_MESSAGES.SERVER_ERROR,
              code: 'SERVER_ERROR',
            };
          }
        }
      }, { signal: clientAbort.signal });

      if (errorPayload) {
        const ep = errorPayload as { error: string; code: string };
        setPendingGeneration(null);
        setErrorCode(ep.code);
        setErrorTraceId(Sentry.lastEventId() ?? null);
        void refreshQuota();
        if (viewRef.current === 'loading') {
          setGuardrailMessage(ep.error);
          setView('error');
        } else {
          actionToast.error(ep.error);
        }
        return;
      }

      if (!resultBlueprint) {
        throw new Error('Stream closed without a result or error event.');
      }

      const blueprint = resultBlueprint as Blueprint;

      if (!blueprint.is_valid) {
        const msg =
          blueprint.rejection_message ??
          'This falls outside the scope of web/AI/workflow projects.';
        setPendingGeneration(null);
        if (viewRef.current === 'loading') {
          setRejectionMessage(msg);
          setView('rejected');
        } else {
          actionToast.error(msg);
        }
        return;
      }

      // Guard a malformed success: a valid flag but empty content would
      // otherwise switch to the result view and render a blank report.
      const hasContent =
        typeof blueprint.text_result === 'string' &&
        blueprint.text_result.trim().length > 0;
      if (!hasContent) {
        setPendingGeneration(null);
        const emptyMsg = 'The blueprint came back empty. Please try again.';
        if (viewRef.current === 'loading') {
          setGuardrailMessage(emptyMsg);
          setView('error');
        } else {
          actionToast.error(emptyMsg);
        }
        return;
      }

      setPendingGeneration(null);
      if (regenerateBlueprintId && blueprint.id === regenerateBlueprintId) {
        // Regenerate path: the server appended a version to an EXISTING row
        // and echoed the parent id back. Don't `add()` (would dupe in the
        // sidebar) — refresh the list so the row's top-level snapshot
        // reflects the new current version.
        void refreshBlueprints();
      } else {
        add(blueprint);
      }
      // Refresh the sidebar quota pill — the row we just inserted is what the
      // server counts, so the "X/Y left" display needs to drop by one.
      void refreshQuota();
      actionToast.success('Blueprint generated', {
        description:
          'The requested blueprint has been successfully created and saved.',
      });
      if (viewRef.current === 'loading') {
        setCurrentBlueprint(blueprint);
        setView('result');
      }
    } catch (err) {
      console.error('Blueprint generation failed:', err);
      setPendingGeneration(null);
      // Audit § 2.3 — distinguish "the SERVER hung past our 120s ceiling"
      // from a generic error. `clientAbort.signal.aborted` is the
      // authoritative signal: only our setTimeout flips it (we don't have
      // a cancel button yet — when we add one, route by `signal.reason`).
      // The user gets a clear, actionable message instead of a generic
      // "something went wrong" plus an indefinite spinner.
      const wasClientTimeout = clientAbort.signal.aborted;
      const message = wasClientTimeout
        ? "The server didn't respond in time. Please try again."
        : err instanceof Error
          ? err.message
          : // Provider-agnostic fallback. The app routes pipeline calls through
            // the AI abstraction (DeepSeek by default, OpenAI/Anthropic when
            // enabled via env), so naming a specific vendor here would be wrong
            // for every deployment that didn't ship on the default. Operators
            // who need a key-specific message see the actionable
            // `PROVIDER_KEY_MISSING` error from `/api/generate` instead. See
            // audit § 1.7.
            'Generation failed. Please try again, or contact support if the problem persists.';
      if (wasClientTimeout) {
        setErrorCode('CLIENT_TIMEOUT');
        setErrorTraceId(Sentry.lastEventId() ?? null);
        if (viewRef.current === 'loading') {
          setGuardrailMessage(message);
          setView('error');
        } else {
          actionToast.error(message);
        }
      } else {
        actionToast.error(message);
        if (viewRef.current === 'loading') {
          setView('home');
        }
      }
    } finally {
      // Always clear the wall-clock timer — on the success path so the
      // timeout doesn't fire late (firing post-success would abort
      // *nothing* but is a leak), and on the error path so the next
      // generation starts with a fresh budget.
      clearTimeout(clientTimeoutHandle);
    }
  }

  function handleBlueprintSelect(blueprint: Blueprint) {
    // Clear any `?b=<id>` deep-link from the URL first. Without this, the
    // deep-link useEffect below re-runs when `currentBlueprint.id` changes,
    // sees the stale URL id, and reverts the selection back to that one —
    // so clicking blueprint B after deep-linking to A would silently snap
    // back to A.
    if (searchParams.get('b')) router.replace('/');
    // Drop any pending regenerate target — otherwise clicking blueprint B in
    // the sidebar after having clicked "Edit & Regenerate" on A would carry
    // the A-regenerate intent into B's next submit.
    setRegeneratingForId(null);
    setCurrentBlueprint(blueprint);
    setView('result');
  }

  function handleNewBlueprint() {
    // Clear any `?b=<id>` deep-link from the URL so the home view can't be
    // re-opened to that blueprint by the deep-link effect below.
    if (searchParams.get('b')) router.replace('/');
    // Same as above — "New blueprint" must NOT silently regenerate the
    // previously-edited row when the user submits the next prompt.
    setRegeneratingForId(null);
    setView('home');
    setCurrentBlueprint(null);
    setGuardrailMessage('');
    setErrorTraceId(null);
    setFormValues({
      inputText: '',
      comfortLevel: 'visual',
      primaryGoal: 'personal',
    });
  }

  /**
   * Mirror `currentBlueprint` in a ref so the deep-link effect below can
   * read its latest value WITHOUT having to list it in the dep array.
   * Listing currentBlueprint?.id there causes a manual-select race: when
   * the user clicks a different blueprint, setCurrentBlueprint fires
   * synchronously but `router.replace('/')` (clearing the `?b=` param) is
   * async — there's a render window where the new state and the stale URL
   * coexist. Re-running the effect in that window made it find the OLD
   * blueprint and snap the selection back. With the ref, the effect only
   * re-runs on URL / list changes, never on currentBlueprint changes.
   */
  const currentBlueprintRef = useRef<Blueprint | null>(currentBlueprint);
  useEffect(() => {
    currentBlueprintRef.current = currentBlueprint;
  }, [currentBlueprint]);

  /**
   * Deep-link fallback (cold load case): if no sessionStorage seed was found
   * — e.g. the URL was pasted into a new tab or the page was reloaded — wait
   * for the blueprint list to load over the network, then open the matching
   * blueprint. If nothing matches, clear the param so the home view renders.
   * For the click-from-Templates flow the seed already populated state, so
   * this effect just re-confirms the match and no-ops.
   */
  useEffect(() => {
    if (!deepLinkId) return;
    if (blueprintsLoading) return; // wait for the list to actually resolve
    const found = blueprints.find((b) => b.id === deepLinkId);
    if (found) {
      if (currentBlueprintRef.current?.id !== found.id) {
        setCurrentBlueprint(found);
        setView('result');
      }
    } else if (currentBlueprintRef.current?.id !== deepLinkId) {
      // No match AND we haven't already resolved this blueprint → the
      // deep link is genuinely stale; clear the param so home renders.
      //
      // Guard rationale: if we ALREADY have this blueprint loaded on
      // screen (currentBlueprintRef matches deepLinkId), a transient
      // empty/stale `blueprints` list — e.g. a background refetch that
      // briefly returned [] while a heavy secondary LLM call had the
      // server busy — must NOT redirect. That was the "modal opened,
      // then closed and threw me back to home" bug.
      router.replace('/');
    }
  }, [deepLinkId, blueprints, blueprintsLoading, router]);

  /**
   * Derived view that suppresses BOTH the home prompt AND a stale-content
   * flash on the result tab while a deep-link is still being resolved
   * (audit § 2.18). Previously only the home → result transition was
   * covered; if the user pasted `/?b=<id>` while another blueprint was
   * already loaded, the previous blueprint flashed for 1-2 frames before
   * the deep-link effect swapped in the new one. The expanded check
   * routes BOTH `home` AND `result` through the loading skeleton until
   * `currentBlueprint.id === deepLinkId`.
   */
  const isResolvingDeepLink =
    Boolean(deepLinkId) && currentBlueprint?.id !== deepLinkId;
  const effectiveView: ViewState = isResolvingDeepLink ? 'loading' : view;

  function handleEditRegenerate() {
    // Same deep-link clear as handleBlueprintSelect — otherwise navigating
    // back to the home prompt while `?b=<id>` is still in the URL bounces
    // straight back into the result view via the deep-link effect.
    if (searchParams.get('b')) router.replace('/');
    if (currentBlueprint) {
      setFormValues({
        inputText: currentBlueprint.input_text,
        comfortLevel: currentBlueprint.comfort_level as 'visual' | 'scripter',
        primaryGoal: currentBlueprint.primary_goal as 'personal' | 'saas',
      });
      // Remember which blueprint we're regenerating — when the user submits
      // the form, the new generation gets appended as a VERSION on this row
      // instead of creating a new top-level entry in the sidebar.
      setRegeneratingForId(currentBlueprint.id);
    }
    setView('home');
    setCurrentBlueprint(null);
  }

  function handleDeleteBlueprint(id: string) {
    remove(id);
    if (currentBlueprint?.id === id) {
      handleNewBlueprint();
    }
  }

  // Load an example idea into the form — prompt + both preset selectors.
  function applyExample(idea: ExampleIdea) {
    setFormValues({
      inputText: idea.prompt,
      comfortLevel: idea.comfortLevel,
      primaryGoal: idea.primaryGoal,
    });
  }

  const generationBusy = !!pendingGeneration;

  // `<main>` is transparent — the body already paints `bg-background`, and
  // keeping `<main>` transparent lets the GradientBackground (fixed, -z-10)
  // bleed full-viewport on the home view. Sidebar + cards have their own bgs
  // so they cover the gradient where they sit.
  return (
    // Templates-style layout: sidebar floats as an absolute overlay so the
    // content area (and the workflow canvas inside it) extends edge-to-edge
    // beneath it — no more "sidebar visually cuts the canvas" line.
    <main className="relative h-svh w-full overflow-hidden">
      {/* Desktop sidebar — overlay, not flex column. The 3px insets match the
          gutters used on /templates. */}
      <div className="hidden lg:block absolute top-3 left-3 bottom-3 z-20">
        <AppSidebar
          blueprints={blueprints}
          pendingGeneration={pendingGeneration}
          currentBlueprintId={currentBlueprint?.id}
          isHome={view === 'home'}
          activeRoute="home"
          onSelect={handleBlueprintSelect}
          onStar={star}
          onRename={rename}
          onDelete={handleDeleteBlueprint}
          onNewBlueprint={handleNewBlueprint}
          onOpenTemplates={() => router.push('/templates')}
        />
      </div>

      {/* Mobile sidebar drawer — only mounted/visible on small screens */}
      <MobileSidebar
        open={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        blueprints={blueprints}
        pendingGeneration={pendingGeneration}
        currentBlueprintId={currentBlueprint?.id}
        activeRoute="home"
        onSelect={handleBlueprintSelect}
        onStar={star}
        onRename={rename}
        onDelete={handleDeleteBlueprint}
        onNewBlueprint={handleNewBlueprint}
        onOpenTemplates={() => router.push('/templates')}
      />

      {/* `tabIndex={-1}` lets the layout's Skip-link move focus here (not just
          scroll). Programmatic focus needs a tabindex; -1 keeps the div out
          of the normal Tab order. */}
      <div className="absolute inset-0 flex flex-col overflow-hidden" id="main-content" tabIndex={-1}>
        {/* Mobile hamburger — visible only on home/loading/rejected/error views.
             On the result view, the hamburger is rendered inline inside ResultTabs. */}
        {view !== 'result' && (
          <div className="absolute top-4 left-4 z-30 lg:hidden">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileSidebarOpen(true)}
              className={cn(
                buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
              )}
            >
              <span
                className={cn(
                  buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
                )}
              >
                <Menu className="size-4" />
              </span>
            </button>
          </div>
        )}

        <div className="flex-1 flex flex-col overflow-y-auto">
          {effectiveView === 'home' && (
            <div className="relative flex flex-col items-center justify-center min-h-full py-10 lg:py-20 px-5 lg:px-6 gap-6 lg:gap-8">

              <GradientBackground />
              <div className="flex flex-col items-center text-center gap-3 lg:gap-4 w-full overflow-hidden">
                {/* whitespace-nowrap prevents wrapping across Typewriter text changes — eliminates layout jump */}
                <h1 className="whitespace-nowrap overflow-hidden text-ellipsis text-3xl sm:text-3xl lg:text-5xl font-heading font-normal leading-tight lg:leading-[4rem] text-foreground">
                  Hi, let&apos;s{' '}
                  <Typewriter
                    text={['explore a new workflow..', 'generate a workflow..', 'create a blueprint..']}
                    speed={65}
                    deleteSpeed={35}
                    waitTime={2000}
                    initialDelay={250}
                    cursorClassName="ml-1 text-muted-foreground"
                  />
                </h1>
              </div>

              <PromptInput
                onSubmit={handleGenerate}
                initialValues={formValues}
                isLoading={generationBusy}
              />

              <IdeaCardStack onPick={applyExample} disabled={generationBusy} />
            </div>
          )}

          {effectiveView === 'loading' && (
            <div className="flex flex-1 items-center justify-center min-h-full">
              <BlueprintLoadingSkeleton activeStep={loadingStep} />
            </div>
          )}

          {effectiveView === 'result' && currentBlueprint && (
            <div className="flex min-h-0 flex-1 flex-col">
              <ResultTabs
                blueprint={currentBlueprint}
                onEditRegenerate={handleEditRegenerate}
                onStar={star}
                onRename={rename}
                onDelete={handleDeleteBlueprint}
                onOpenMobileMenu={() => setMobileSidebarOpen(true)}
                isMobileMenuOpen={mobileSidebarOpen}
                onVersionPromoted={async () => {
                  // Promote mirrors the chosen version into top-level columns
                  // server-side; refresh the list, then sync `currentBlueprint`
                  // to the freshly-fetched row so the canvas reflects the new
                  // current. Without this, the page would keep rendering the
                  // pre-promote snapshot until the next navigation.
                  const next = await refreshBlueprints();
                  const updated = next.find((b) => b.id === currentBlueprint.id);
                  if (updated) setCurrentBlueprint(updated);
                }}
                onSharedStateChanged={() => {
                  // Audit hardening H-1: after the owner toggles public
                  // share on/off, refetch the sidebar's blueprints so
                  // the module-level `useBlueprints` cache picks up the
                  // new `is_public` + `share_slug` values. Without this
                  // the /shared-blueprints dashboard is stale until a
                  // full reload. Fire-and-forget — no await needed;
                  // the modal already updated its own local state.
                  void refreshBlueprints();
                }}
              />
            </div>
          )}

          {effectiveView === 'rejected' && (
            <div className="flex items-center justify-center min-h-full p-8">
              <OutOfScopeCard message={rejectionMessage} onTryAgain={handleNewBlueprint} />
            </div>
          )}

          {effectiveView === 'error' && (
            <div className="flex items-center justify-center min-h-full p-8">
              <OutOfScopeCard
                title={
                  errorCode === 'BURST_QUOTA_EXCEEDED'
                    ? 'Take a short break'
                    : errorCode === 'QUOTA_EXCEEDED'
                      ? 'Daily limit reached'
                      : "Couldn't generate blueprint"
                }
                message={guardrailMessage}
                onTryAgain={handleNewBlueprint}
                footerText={
                  errorCode === 'QUOTA_EXCEEDED' || errorCode === 'BURST_QUOTA_EXCEEDED'
                    ? 'Your quota resets on a rolling 24-hour window — each generation frees up 24 hours after it ran.'
                    : null
                }
                traceId={errorTraceId}
              />
            </div>
          )}
        </div>

        {/* Anonymous sign-in prompt — surfaces when an anonymous visitor
            tries to Generate. See `signInPromptOpen` state comment above
            for rationale. The modal handles its own redirect to /sign-in
            with a redirect_url back to `/`. */}
        <SignInPromptModal
          open={signInPromptOpen}
          onClose={() => setSignInPromptOpen(false)}
          action="generate a blueprint"
        />

        {/* WelcomeCard — on mobile: full-width bottom overlay with backdrop-blur gradient
                          on desktop: floating bottom-right card */}
        <AnimatePresence>
          {effectiveView === 'home' && showWelcomeCard && isUserLoaded && (
            <>
              {/* Mobile wrapper — full-width sticky bottom, backdrop-blur + gradient (Figma 1804:6884) */}
              <motion.div
                key="welcome-card-mobile"
                className="absolute inset-x-0 bottom-0 z-50 flex justify-center lg:hidden
                           backdrop-blur-[4px] bg-gradient-to-b from-black/16 to-transparent
                           pt-10 pb-3 px-3"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <WelcomeCard
                  name={user?.firstName ?? user?.username ?? 'there'}
                  onContinue={() => setShowWelcomeCard(false)}
                />
              </motion.div>

              {/* Desktop wrapper — absolute bottom-right floating card */}
              <motion.div
                key="welcome-card-desktop"
                className="absolute bottom-2 right-2 z-50 hidden lg:block"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <WelcomeCard
                  name={user?.firstName ?? user?.username ?? 'there'}
                  onContinue={() => setShowWelcomeCard(false)}
                />
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}

/**
 * Default export — wraps the page in a Suspense boundary because
 * `useSearchParams` (used by the `?b=<id>` deep-link) requires one when the
 * page is being prerendered in Next.js 16.
 */
export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomePageContent />
    </Suspense>
  );
}
