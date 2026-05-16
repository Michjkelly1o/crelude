import { AuthMarketingPanel } from '@/components/auth/AuthMarketingPanel';
import { SignInForm } from '@/components/auth/SignInForm';

export default function SignInPage() {
  return (
    <div className="flex h-full min-h-0 w-full">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden px-6 py-6 sm:py-8">
        <SignInForm className="min-h-0" />
      </div>
      <AuthMarketingPanel />
    </div>
  );
}
