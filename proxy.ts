/**
 * Centralized auth gate for every page + API route in this app.
 *
 * Next.js 16 renamed the `middleware.ts` file convention to `proxy.ts`
 * (same runtime semantics, same Edge-runtime contract).
 *
 * AUTH MODEL — default-public, explicit-protect (audit 2026-07-01)
 * ────────────────────────────────────────────────────────────────
 * Every request is allowed through the middleware by default. Only the
 * routes in `isProtectedRoute` are gated at this layer. This inversion
 * (previously default-protect, explicit-public) supports the ChatGPT-
 * style browse experience: anonymous visitors can read the landing
 * page, browse templates, and view a shared blueprint, but performing
 * a mutating action (Generate, Save, Duplicate) requires sign-in.
 *
 * Why this is safe:
 * Every API route under `app/api/**` already calls `auth()` inside its
 * handler as defense-in-depth. So even though the middleware allows the
 * request through, unauthenticated hits to `/api/generate` etc. still
 * return 401 from the route body. The middleware gate is therefore
 * reserved for PAGE routes where a server component would render a
 * private surface for an anonymous user before we could redirect.
 *
 * PUBLIC (no gate — default): /, /templates, /templates/[id],
 *   /shared/[slug], /sign-in*, /privacy, /terms, /release-notes,
 *   /help, /api/logo, plus every /api/** route (each re-checks auth
 *   internally), and 404 / unknown paths (friendly not-found renders).
 *
 * EXPLICITLY GATED (this file): the dev test harnesses only.
 */
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

/**
 * Routes gated by this middleware. Anything NOT matching here is allowed
 * through and either (a) is a public page, or (b) will be gated by its
 * own `auth()` check inside the route handler.
 */
const isProtectedRoute = createRouteMatcher([
  '/dev/(.*)',
  '/n8n-scaffold-test(.*)',
  '/pdf-test(.*)',
  '/database-schema-test(.*)',
]);

/** Next.js 16+ proxy (replaces the deprecated `middleware.ts` file name). */
export const proxy = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect({
      unauthenticatedUrl: new URL('/sign-in', req.url).toString(),
    });
  }
});

export const config = {
  matcher: [
    // `studio` is excluded — the Sanity Studio (/studio) has its own auth
    // and is a heavy client app; Clerk middleware must not intercept its
    // many sub-path + asset requests.
    '/((?!_next|studio|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
