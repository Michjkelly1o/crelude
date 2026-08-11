'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth, useClerk } from '@clerk/nextjs';
import { useSignIn, useSignUp } from '@clerk/nextjs/legacy';
import { isClerkAPIResponseError } from '@clerk/nextjs/errors';
import { useRouter } from 'next/navigation';
import { Loader2, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GoogleIcon } from '@/components/auth/GoogleIcon';
import { Button } from '@/components/ui/button';
import { TextFieldInput } from '@/components/ui/text-field-input';
import { OtpInput } from '@/components/ui/otp-input';

type Step = 'email' | 'code';
type AuthFlow = 'signin' | 'signup';
type PendingAction = 'email' | 'google' | 'verify' | 'resend';

/** Audit § 2.6 — initial cooldown after sending a code AND between resends. */
const RESEND_COOLDOWN_SECONDS = 60;

export function SignInForm({ className }: { className?: string }) {
  const router = useRouter();
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { setActive } = useClerk();
  const { isLoaded: signInLoaded, signIn } = useSignIn();
  const { isLoaded: signUpLoaded, signUp } = useSignUp();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>('email');
  const [flow, setFlow] = useState<AuthFlow>('signin');
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // Audit § 2.6 — resend-code cooldown. Counts down every second from
  // RESEND_COOLDOWN_SECONDS after each send (initial + resends). The
  // resend button stays disabled with a countdown label until 0, so
  // users can't spam Clerk's email endpoint or rack up email costs.
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Audit § 3.2 — was a `setTimeout` chain that re-scheduled on every
  // render. Under React StrictMode's double-invoke, two timers could
  // decrement the same state in the same tick. The useRef-tracked
  // active handle clears any prior schedule before queuing the next so
  // exactly one timer is in flight at a time.
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (cooldownTimerRef.current) {
      clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    if (cooldownSeconds <= 0) return;
    cooldownTimerRef.current = setTimeout(() => {
      cooldownTimerRef.current = null;
      setCooldownSeconds((s) => s - 1);
    }, 1000);
    return () => {
      if (cooldownTimerRef.current) {
        clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, [cooldownSeconds]);

  useEffect(() => {
    if (authLoaded && isSignedIn) {
      router.replace('/');
    }
  }, [authLoaded, isSignedIn, router]);

  const ready = signInLoaded && signUpLoaded && authLoaded;

  const onGoogle = useCallback(async () => {
    if (!signIn) return;
    setFormError(null);
    setPending('google');
    try {
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sign-in/sso-callback',
        redirectUrlComplete: '/',
      });
    } catch (e) {
      setFormError(extractErrorMessage(e));
      setPending(null);
    }
  }, [signIn]);

  const onContinueEmail = useCallback(async () => {
    if (!signIn || !signUp || !email.trim()) {
      setFormError('Enter your email.');
      return;
    }
    setFormError(null);
    setPending('email');
    const address = email.trim();

    try {
      await signIn.create({ identifier: address });

      const emailFactor = signIn.supportedFirstFactors?.find((f) => f.strategy === 'email_code') as
        | { strategy: 'email_code'; emailAddressId: string }
        | undefined;

      if (!emailFactor?.emailAddressId) {
        setFormError('Email code sign-in is not available. Enable it in the Clerk Dashboard.');
        setPending(null);
        return;
      }

      await signIn.prepareFirstFactor({
        strategy: 'email_code',
        emailAddressId: emailFactor.emailAddressId,
      });

      setFlow('signin');
      setStep('code');
      // Start the resend cooldown immediately so the user sees a
      // countdown the moment they land on the code step.
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      if (!isClerkAPIResponseError(err)) {
        setFormError('Something went wrong. Try again.');
        setPending(null);
        return;
      }

      const code0 = err.errors?.[0]?.code;
      if (
        code0 === 'form_identifier_not_found' ||
        code0 === 'identifier_not_found' ||
        code0 === 'external_account_not_found'
      ) {
        try {
          await signUp.create({ emailAddress: address });
          await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
          setFlow('signup');
          setStep('code');
          setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
        } catch (e2) {
          setFormError(extractErrorMessage(e2));
        }
        setPending(null);
        return;
      }

      setFormError(err.errors?.[0]?.message ?? 'Sign-in failed.');
      setPending(null);
      return;
    }

    setPending(null);
  }, [email, signIn, signUp]);

  const onVerifyCode = useCallback(async (codeOverride?: string) => {
    // `codeOverride` lets the OTP input auto-submit with the freshly typed
    // value, sidestepping a stale `code` state read on the final keystroke.
    const c = (codeOverride ?? code).trim();
    if (!signIn || !signUp || !c) {
      setFormError('Enter the code from your email.');
      return;
    }
    setFormError(null);
    setPending('verify');

    try {
      if (flow === 'signin') {
        const res = await signIn.attemptFirstFactor({
          strategy: 'email_code',
          code: c,
        });
        if (res.status === 'complete' && signIn.createdSessionId) {
          await setActive({ session: signIn.createdSessionId });
          router.replace('/');
          return;
        }
      } else {
        const res = await signUp.attemptEmailAddressVerification({ code: c });
        if (res.status === 'complete' && signUp.createdSessionId) {
          await setActive({ session: signUp.createdSessionId });
          router.replace('/');
          return;
        }
      }
      setFormError('Could not verify. Check the code and try again.');
    } catch (e) {
      setFormError(extractErrorMessage(e));
    } finally {
      setPending(null);
    }
  }, [code, flow, router, setActive, signIn, signUp]);

  const onResendCode = useCallback(async () => {
    if (!signIn || !signUp || cooldownSeconds > 0 || pending !== null) return;
    setFormError(null);
    setPending('resend');
    try {
      if (flow === 'signin') {
        const emailFactor = signIn.supportedFirstFactors?.find((f) => f.strategy === 'email_code') as
          | { strategy: 'email_code'; emailAddressId: string }
          | undefined;
        if (!emailFactor?.emailAddressId) {
          setFormError('Could not resend. Try going back and entering your email again.');
          setPending(null);
          return;
        }
        await signIn.prepareFirstFactor({
          strategy: 'email_code',
          emailAddressId: emailFactor.emailAddressId,
        });
      } else {
        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      }
      // Reset code input — the prior code is now invalid because Clerk
      // issued a new one. Without this the user could mistakenly submit
      // the stale code and see a confusing "wrong code" error.
      setCode('');
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (e) {
      setFormError(extractErrorMessage(e));
    } finally {
      setPending(null);
    }
  }, [cooldownSeconds, flow, pending, signIn, signUp]);

  const backToEmail = () => {
    setStep('email');
    setCode('');
    setFormError(null);
    setCooldownSeconds(0);
  };

  if (!ready) {
    return (
      <div className={cn('flex min-h-[200px] items-center justify-center', className)}>
        <Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden />
      </div>
    );
  }

  const isBusy = pending !== null;

  return (
    <div className={cn('flex w-full max-w-full sm:max-w-[440px] flex-col gap-5 sm:gap-6', className)}>
      <h1 className="text-center font-heading text-3xl sm:text-5xl font-normal leading-none tracking-normal text-foreground">
        Hi, let&apos;s map out your workflow
      </h1>

      {step === 'email' ? (
        <>
          <TextFieldInput
            id="auth-email"
            aria-label="Email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="Your email"
            // Password managers (1Password, LastPass, Bitwarden, iCloud
            // Keychain) and grammar tools (Grammarly) inject attributes
            // like `data-1p-ignore`, `data-lastpass-icon-root`,
            // `data-gramm="false"` onto email + password fields BEFORE
            // React hydrates. React 19 then flags the resulting
            // server↔client attribute drift as a hydration warning even
            // though the mismatch is benign — we WANT extensions to
            // decorate the field so users' password managers work.
            //
            // `suppressHydrationWarning` scopes the opt-out to this
            // input only; hydration warnings on every other element
            // still surface as normal. See React docs:
            // https://react.dev/reference/react-dom/client/hydrateRoot#suppressing-unavoidable-hydration-mismatch-errors
            suppressHydrationWarning
            value={email}
            onChange={(e) => {
              // Audit § 3.11 — trim whitespace immediately on input so
              // a pasted email like " alice@example.com " can't reach
              // Clerk and produce a confusing "identifier not found"
              // error. Trimming on change (not on submit) means what
              // the user sees in the field IS what gets submitted, so
              // there's no surprise correction.
              setEmail(e.target.value.replace(/^\s+|\s+$/g, ''));
              if (formError) setFormError(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && void onContinueEmail()}
            leftIcon={<Mail aria-hidden />}
            error={formError ?? undefined}
          />

          <Button
            type="button"
            hierarchy="Primary"
            size="lg"
            className="w-full"
            disabled={isBusy}
            onClick={() => void onContinueEmail()}
          >
            {pending === 'email' ? <Loader2 className="size-5 animate-spin shrink-0" aria-hidden /> : null}
            Continue with email
          </Button>

          <div className="flex w-full items-center gap-4">
            <div className="h-px flex-1 bg-border dark:bg-border" />
            <span className="text-sm font-normal text-caption-light">or</span>
            <div className="h-px flex-1 bg-border dark:bg-border" />
          </div>

          <Button
            type="button"
            hierarchy="Secondary gray"
            size="lg"
            className="w-full dark:border-input [&>span]:dark:bg-card [&>span]:dark:text-foreground [&>span]:after:dark:shadow-none"
            disabled={isBusy}
            onClick={() => void onGoogle()}
          >
            {pending === 'google' ? <Loader2 className="size-[18px] shrink-0 animate-spin" aria-hidden /> : null}
            {pending !== 'google' ? <GoogleIcon className="size-[18px] shrink-0" /> : null}
            Continue with Google
          </Button>

          {/*
            Audit § 2.6 — Terms of Service link added alongside the
            existing Privacy link. The `/terms` route already exists;
            the legal copy already references both. Without the link the
            user has no in-flow path to read the terms they're agreeing
            to, which is a compliance gap.
          */}
          <p className="flex flex-wrap items-center justify-center gap-1 text-center text-base font-medium text-caption-light">
            <span>By continuing, you acknowledge Blueprint&apos;s</span>
            <Link
              href="/privacy"
              className="font-medium text-foreground underline-offset-2 hover:underline dark:text-muted-foreground"
            >
              Privacy Policy
            </Link>
            <span>and</span>
            <Link
              href="/terms"
              className="font-medium text-foreground underline-offset-2 hover:underline dark:text-muted-foreground"
            >
              Terms of Service
            </Link>
            <span>.</span>
          </p>
        </>
      ) : (
        <>
          <p className="text-center text-sm font-medium text-muted-foreground dark:text-muted-foreground">
            We sent a code to <span className="text-foreground dark:text-foreground">{email}</span>
          </p>

          <OtpInput
            value={code}
            autoFocus
            disabled={isBusy}
            error={formError ?? undefined}
            onChange={(val) => {
              // Audit § 3.12 — strip every non-digit. Email clients
              // sometimes paste a trailing newline or invisible chars;
              // the existing `onVerifyCode` did a `.trim()` on submit
              // but the visible value drifted from the submitted one.
              // Sanitizing on change keeps them aligned.
              setCode(val.replace(/\D+/g, ''));
              if (formError) setFormError(null);
            }}
            onComplete={(val) => {
              // Auto-submit once all six digits are in. Same digit-only
              // filter as the onChange path so a paste-with-newline
              // doesn't accidentally fire submit at 7 chars.
              const cleaned = val.replace(/\D+/g, '');
              if (!isBusy && cleaned.length === val.replace(/\s+/g, '').length) {
                void onVerifyCode(cleaned);
              }
            }}
          />

          <Button
            type="button"
            hierarchy="Primary"
            size="lg"
            className="w-full"
            disabled={isBusy}
            onClick={() => void onVerifyCode()}
          >
            {pending === 'verify' ? <Loader2 className="size-5 shrink-0 animate-spin" aria-hidden /> : null}
            Verify and continue
          </Button>

          {/*
            Audit § 2.6 — resend code button with cooldown.
            Disabled state has two sources:
              - cooldown > 0 → show "Resend code (Ns)" countdown
              - cooldown == 0 → enabled, label is just "Resend code"
            We also disable while another action is in-flight so a
            double-click on Resend + Verify can't collide.
          */}
          <Button
            type="button"
            hierarchy="Link color"
            size="md"
            className="w-full justify-center"
            disabled={isBusy || cooldownSeconds > 0}
            onClick={() => void onResendCode()}
          >
            {pending === 'resend' ? <Loader2 className="size-4 animate-spin shrink-0" aria-hidden /> : null}
            {cooldownSeconds > 0 ? `Resend code (${cooldownSeconds}s)` : 'Resend code'}
          </Button>

          <Button
            type="button"
            hierarchy="Link color"
            size="md"
            className="w-full justify-center"
            disabled={isBusy}
            onClick={backToEmail}
          >
            Use a different email
          </Button>
        </>
      )}

    </div>
  );
}

function extractErrorMessage(e: unknown): string {
  if (isClerkAPIResponseError(e)) {
    return e.errors?.[0]?.message ?? 'Request failed.';
  }
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}
