/**
 * Static Help Center fallback.
 *
 * Rendered by the /help hub when Sanity has no published articles yet
 * (fresh install, or before content is seeded). Keeps the Help Center
 * genuinely useful during the transition instead of showing a bare
 * "no articles" state. Once you publish articles in the Sanity Studio,
 * the dynamic hub takes over automatically.
 *
 * Content mirrors docs/Help-Center-Seed-Articles.md — the same topics
 * you'll turn into full Sanity articles.
 */
import { LegalLayout } from '@/components/legal/LegalLayout';

const sections = [
  {
    id: 'getting-started',
    heading: 'Getting Started with Crelude',
    content: (
      <>
        <p>
          Crelude turns a plain-language project idea into a complete technical blueprint — recommended stack, workflow diagram, financial forecast, and a build plan ready to paste into your AI coding tool.
        </p>
        <p>The fastest way to see what Crelude does is to browse the Templates gallery — it&apos;s public, no account needed. Each template is a fully-realized blueprint you can read end to end.</p>
      </>
    ),
  },
  {
    id: 'generate-blueprint',
    heading: 'Generate your first blueprint',
    content: (
      <>
        <p>From the home page:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Type a short description of what you want to build (a sentence or two).</li>
          <li>Pick a comfort level — Visual/No-Code or Personal tool.</li>
          <li>Click <strong className="font-semibold text-foreground">Generate blueprint</strong>. Generation streams progress live and typically takes 30–90 seconds.</li>
        </ul>
        <p>Every generation is saved automatically to your Recents list in the sidebar.</p>
      </>
    ),
  },
  {
    id: 'sharing',
    heading: 'Share a blueprint publicly',
    content: (
      <>
        <p>Any blueprint you own can be shared with a one-click public link.</p>
        <ol className="list-decimal pl-5 space-y-1">
          <li>Open the blueprint from your Recents.</li>
          <li>Click <strong className="font-semibold text-foreground">Share</strong> in the header.</li>
          <li>Toggle <strong className="font-semibold text-foreground">Public link</strong> on.</li>
          <li>Copy the URL and send it. Anyone with the link can view it; signed-in visitors can duplicate it into their own account.</li>
        </ol>
        <p>Manage or revoke your links anytime via the profile dropdown → Shared blueprints.</p>
      </>
    ),
  },
  {
    id: 'quotas',
    heading: 'Generation quotas',
    content: (
      <>
        <p>Blueprint generation uses paid LLM calls, so accounts have a daily quota. Your remaining quota shows in the sidebar profile card under <strong className="font-semibold text-foreground">Generation</strong>.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Each successful generation counts as one against your daily quota.</li>
          <li>Quotas refill on a rolling 24-hour window — each generation frees up 24 hours after it ran.</li>
          <li>Templates never count against your quota — they&apos;re pre-generated static content.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'account',
    heading: 'Manage or delete your account',
    content: (
      <>
        <p>Everything account-related lives under the profile dropdown in the sidebar: update your Profile, switch Theme, or Log Out.</p>
        <p>
          Deleting your account (Profile → Delete account) is permanent — it removes every saved blueprint plus your login. To prevent accidents, you&apos;re asked to type your email to confirm.
        </p>
      </>
    ),
  },
  {
    id: 'contact',
    heading: 'Still need help?',
    content: (
      <p>
        If you can&apos;t find what you&apos;re looking for, email us at{' '}
        <a href="mailto:michjkellyux@gmail.com" className="font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground transition-colors">
          michjkellyux@gmail.com
        </a>
        {' '}and we&apos;ll get back to you as soon as we can.
      </p>
    ),
  },
];

export function StaticHelpFallback() {
  return (
    <LegalLayout
      title="Help Center"
      lastUpdated="Last Updated: July 20, 2026"
      intro="Answers to common questions about Crelude. Tap any topic to expand it."
      sections={sections}
      contentId="help-content"
      variant="accordion"
      icon="life-buoy"
    />
  );
}
