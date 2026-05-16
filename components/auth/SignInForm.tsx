'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth, useClerk } from '@clerk/nextjs';
import { useSignIn, useSignUp } from '@clerk/nextjs/legacy';
import { isClerkAPIResponseError } from '@clerk/nextjs/errors';
import { useRouter } from 'next/navigation';
import { Loader2, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GoogleIcon } from '@/components/auth/GoogleIcon';
import { Button } from '@/components/ui/button';
import { TextFieldInput } from '@/components/ui/text-field-input';

type Step = 'email' | 'code';
type AuthFlow = 'signin' | 'signup';
type PendingAction = 'email' | 'google' | 'verify';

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

  const onVerifyCode = useCallback(async () => {
    if (!signIn || !signUp || !code.trim()) {
      setFormError('Enter the code from your email.');
      return;
    }
    setFormError(null);
    setPending('verify');
    const c = code.trim();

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

  const backToEmail = () => {
    setStep('email');
    setCode('');
    setFormError(null);
  };

  if (!ready) {
    return (
      <div className={cn('flex min-h-[200px] items-center justify-center', className)}>
        <Loader2 className="size-8 animate-spin text-stone-400" aria-hidden />
      </div>
    );
  }

  const isBusy = pending !== null;

  return (
    <div className={cn('flex w-full max-w-[440px] flex-col gap-6', className)}>
      <h1 className="text-center font-heading text-5xl font-normal leading-none tracking-normal text-black dark:text-stone-50">
        Welcome to Bleuprint
      </h1>

      {step === 'email' ? (
        <>
          <TextFieldInput
            id="auth-email"
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="Your email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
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
            <div className="h-px flex-1 bg-stone-200 dark:bg-stone-700" />
            <span className="text-sm font-normal text-[#99a1af]">or</span>
            <div className="h-px flex-1 bg-stone-200 dark:bg-stone-700" />
          </div>

          <Button
            type="button"
            hierarchy="Secondary gray"
            size="lg"
            className="w-full dark:border-stone-600 [&>span]:dark:bg-stone-900 [&>span]:dark:text-stone-100 [&>span]:after:dark:shadow-none"
            disabled={isBusy}
            onClick={() => void onGoogle()}
          >
            {pending === 'google' ? <Loader2 className="size-[18px] shrink-0 animate-spin" aria-hidden /> : null}
            {pending !== 'google' ? <GoogleIcon className="size-[18px] shrink-0" /> : null}
            Continue with Google
          </Button>

          <p className="flex flex-wrap items-center justify-center gap-1 text-center text-base font-medium text-[#99a1af]">
            <span>By continuing, you acknowledge Blueprint&apos;s</span>
            <Link
              href="/privacy"
              className="font-medium text-stone-800 underline-offset-2 hover:underline dark:text-stone-200"
            >
              Privacy Policy.
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-center text-sm font-medium text-stone-600 dark:text-stone-400">
            We sent a code to <span className="text-stone-900 dark:text-stone-100">{email}</span>
          </p>

          <TextFieldInput
            id="auth-code"
            label="Verification code"
            type="text"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Enter code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\s/g, ''));
              if (formError) setFormError(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && void onVerifyCode()}
            error={formError ?? undefined}
            showErrorIcon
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
