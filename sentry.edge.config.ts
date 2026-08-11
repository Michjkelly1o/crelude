// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  // DSN comes from env so dev/staging/prod can point at separate projects.
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // 10% sampling — keeps free-tier perf quota healthy.
  tracesSampleRate: 0.1,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // PII forwarding is OFF. Same rationale as in sentry.server.config.ts:
  // sendDefaultPii would auto-forward cookies, auth tokens, and user input
  // bodies to Sentry, which would be a GDPR / CCPA exposure. Attach PII per
  // event with `Sentry.setUser` / `Sentry.setExtra` instead.
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
});
