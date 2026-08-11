// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  // DSN comes from env so we can swap dev / staging / prod projects later.
  // NEXT_PUBLIC_ prefix makes it available in the browser bundle.
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // 10% sampling — same rationale as sentry.server.config.ts.
  tracesSampleRate: 0.1,
  // Enable logs to be sent to Sentry
  enableLogs: true,

  // PII forwarding is OFF on the browser too. Same rationale as the server
  // config: sendDefaultPii would attach IP address, cookies, and other
  // browser-side identifiers to every event. Attach PII per event with
  // `Sentry.setUser` / `Sentry.setExtra` instead.
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
