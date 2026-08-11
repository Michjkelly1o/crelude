import { AuthMarketingPanel } from '@/components/auth/AuthMarketingPanel';
import { SignInForm } from '@/components/auth/SignInForm';

export default function SignInPage() {
  return (
    <div className="flex flex-1 h-full min-h-0 w-full">
      {/* Form column — full width on mobile, half on desktop */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden px-5 py-5 sm:px-6 sm:py-8">
        <SignInForm className="min-h-0" />
      </div>
      {/* Marketing panel — hidden on mobile/tablet, visible on lg+ */}
      <AuthMarketingPanel />
    </div>
  );
}
