import { AuthenticateWithRedirectCallback } from '@clerk/nextjs';

export default function SignInSSOCallbackPage() {
  return (
    <AuthenticateWithRedirectCallback
      continueSignUpUrl="/sign-in"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
    />
  );
}
