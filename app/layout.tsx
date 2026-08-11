import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import { Geist, Geist_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SidebarStateProvider } from '@/lib/sidebar-state-context';
import { SentryUserSync } from '@/components/SentryUserSync';
import { MotionRoot } from '@/components/MotionRoot';
import { AxeDevReporter } from '@/components/AxeDevReporter';
import { DevConfigButton } from '@/components/dev/DevConfigButton';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Crelude — AI-Powered Technical Planning',
  description:
    'Transform your project idea into a comprehensive technical blueprint with visual workflow diagrams. Built for solo developers, indie hackers, and vibe coders.',
  keywords: [
    'technical architecture',
    'AI blueprint',
    'tech stack',
    'workflow diagram',
    'solo developer',
    'indie hacker',
  ],
  openGraph: {
    title: 'Crelude',
    description:
      'AI-powered technical blueprints for solo developers and indie hackers.',
    type: 'website',
  },
  /**
   * Theme-aware favicons.
   *
   * Yes, favicons CAN be theme-aware — via `prefers-color-scheme` media
   * queries on `<link rel="icon">`. Browser support today:
   *   Safari 13+      ✅ swaps based on OS theme
   *   Firefox 41+     ✅ swaps based on OS theme
   *   Chrome / Edge   ⚠️ ignore the media query and use the FIRST entry
   *                     (no bug filed as of 2026-07 — it's just not
   *                     implemented). So Chrome users always see the
   *                     light-mode variant regardless of their OS theme.
   *
   * Trade-off accepted: the light-logo (black mark) reads acceptably on
   * both Chrome's light + dark tab strip, so a Chrome dark-mode user
   * gets a slightly-lower-contrast icon but nothing broken.
   *
   * Files are served as WEBP straight from `public/logo/`. Chrome,
   * Firefox, Safari (14+) all accept WEBP in `<link rel="icon">`, and
   * shipping the mastered logo directly saves an intermediate PNG
   * regen step in the build. Filesize is ~13 KB each — well under any
   * budget concern.
   */
  icons: {
    icon: [
      {
        url: '/logo/light-logo.webp',
        media: '(prefers-color-scheme: light)',
        type: 'image/webp',
      },
      {
        url: '/logo/dark-logo.webp',
        media: '(prefers-color-scheme: dark)',
        type: 'image/webp',
      },
    ],
    apple: '/logo/light-logo.webp',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-in" afterSignOutUrl="/sign-in">
      <SentryUserSync />
      {/* Dev-only axe-core scanner — see components/AxeDevReporter.tsx.
          Renders null in production and the import is no-op at the
          module level, so prod payload is unaffected. */}
      <AxeDevReporter />
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
        >
          {/*
            Skip link — the first focusable element in <body>. Keyboard +
            screen-reader users hit Tab once after page load and immediately
            see a "Skip to main content" affordance that jumps past the
            sidebar / sign-in chrome. Visually hidden by default, made
            visible on focus via the .sr-only / focus:not-sr-only pair.

            Pages render their primary content inside <main id="main-content">,
            which is the anchor target. New top-level views MUST keep that id
            on their primary <main> so this link keeps working.
          */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          >
            Skip to main content
          </a>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            <MotionRoot>
              <TooltipProvider delay={0}>
                <SidebarStateProvider>
                  {children}
                </SidebarStateProvider>
              </TooltipProvider>
            </MotionRoot>
            <Toaster
              richColors
              position="top-right"
              offset={{ top: 16, right: 16 }}
              mobileOffset={{ top: 16 }}
            />
            {/* Dev-only AI config FAB — renders the bottom-right
                floating button + its config modal on EVERY page. The
                component internally returns null in production
                (NODE_ENV check), so prod bundles tree-shake the whole
                tree away. */}
            <DevConfigButton />
          </ThemeProvider>
          {/* Vercel Analytics — page views + lightweight events. No-op in
              local dev. Starts collecting once deployed to Vercel and the
              project's Analytics tab is enabled. */}
          <Analytics />
          {/* Vercel Speed Insights — Core Web Vitals (LCP/CLS/INP/TTFB/FCP)
              sampled per visit. Same "enable on Vercel project" toggle as
              Analytics; no-op locally. Sits in <body> so its script is
              deferred and never blocks LCP. */}
          <SpeedInsights />
        </body>
      </html>
    </ClerkProvider>
  );
}
