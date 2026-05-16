import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16 text-stone-800">
      <h1 className="font-heading text-3xl text-stone-900">Privacy</h1>
      <p className="mt-4 text-sm leading-6 text-stone-600">
        Blueprint&apos;s privacy policy will live here. Replace this page with your legal content.
      </p>
      <Link href="/sign-in" className="mt-8 inline-block text-sm font-medium text-stone-800 underline-offset-2 hover:underline">
        Back to sign in
      </Link>
    </main>
  );
}
