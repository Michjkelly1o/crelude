import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import { Geist, Geist_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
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
  title: 'Tech Blueprint Architect — AI-Powered Technical Planning',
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
    title: 'Tech Blueprint Architect',
    description:
      'AI-powered technical blueprints for solo developers and indie hackers.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-in" afterSignOutUrl="/sign-in">
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
        >
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            <TooltipProvider delay={0}>
              {children}
            </TooltipProvider>
            <Toaster
              richColors
              position="top-right"
              offset={{ top: 30, right: 20 }}
              mobileOffset={{ top: 30, right: 20 }}
            />
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
