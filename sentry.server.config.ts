// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  // DSN is pulled from env so dev / staging / prod can point at separate
  // Sentry projects later. If unset, Sentry.init silently no-ops — fine.
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // 10% sampling — stays within the 10K/month free-tier perf quota even at
  // hundreds of MAU while still giving a representative sample. Bump back
  // toward 1.0 only when actively hunting a performance regression.
  tracesSampleRate: 0.1,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // PII forwarding is OFF. With sendDefaultPii: true, Sentry would auto-attach
  // request headers (cookies, auth tokens), request bodies (user blueprint
  // input text), and other identifiers to every event — a GDPR / CCPA
  // exposure. Keep this false; if you ever need targeted PII for a specific
  // incident, scope it via `Sentry.setUser` / `Sentry.setExtra` at the
  // capture call site instead of opting in globally.
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
});
