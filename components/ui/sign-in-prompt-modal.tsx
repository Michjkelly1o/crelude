'use client';

/**
 * Sign-in prompt modal — surfaces when an anonymous user attempts a
 * PROTECTED ACTION (Generate blueprint, Save Template, Duplicate a
 * shared blueprint, etc.).
 *
 * Rationale (audit 2026-07-01, ChatGPT-style browse):
 * The alternative to this modal is letting the anonymous user click
 * through to a 401 API error, which reads as "the app is broken."
 * Instead we intercept the click, surface a friendly explanation of
 * why they need to sign in, and hand them off to Clerk's sign-in
 * flow with a `redirect_url` back to the page they were on — so
 * post-signin they land exactly where they left off and can retry
 * the action they came for.
 *
 * The modal itself is a thin wrapper around `ModalShell` for
 * consistency with the rest of the app's modals (LogoutModal,
 * DeleteBlueprintModal, etc.) — same look, same focus trap, same
 * Escape / backdrop-click behavior.
 */
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { ModalShell } from '@/components/ui/modal-shell';

export interface SignInPromptModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * The action the user was trying to take, phrased as a verb clause.
   * Rendered in the description as "Sign in to {action}." Keep it
   * short and lowercase — e.g. "generate a blueprint", "save this
   * template", "duplicate this workflow".
   *
   * Defaults to "continue" so callers that don't have a specific
   * verb still get a coherent sentence.
   */
  action?: string;
  /**
   * Optional URL to redirect back to after sign-in completes.
   * Defaults to the current pathname + search — which is almost
   * always what you want. Override only when the target page is
   * different from the one the modal opened on (e.g. after a
   * "duplicate this shared blueprint" flow that should land on the
   * user's own copy).
   */
  redirectUrl?: string;
}

export function SignInPromptModal({
  open,
  onClose,
  action = 'continue',
  redirectUrl,
}: SignInPromptModalProps) {
  const router = useRouter();

  const handleSignIn = () => {
    // Snapshot the redirect target at click time (not mount time) so
    // that a modal left open across route changes still points at the
    // CURRENT page instead of the page it was opened on.
    const target =
      redirectUrl ??
      (typeof window !== 'undefined'
        ? window.location.pathname + window.location.search
        : '/');
    // Encoding matters: `redirect_url` gets appended as a query param,
    // and paths can contain `&` or `#` that would break parsing if
    // not encoded. Clerk's sign-in page honors this param and routes
    // back to it on success.
    const signInUrl = `/sign-in?redirect_url=${encodeURIComponent(target)}`;
    router.push(signInUrl);
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={LogIn}
      title="Sign in to continue"
      description={`Sign in to ${action}. You'll come right back to this page.`}
      confirmLabel="Sign in"
      onConfirm={handleSignIn}
    />
  );
}
