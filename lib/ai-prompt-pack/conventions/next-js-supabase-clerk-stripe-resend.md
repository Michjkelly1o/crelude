---
id: next-supabase-clerk-stripe-resend
display_name: Next.js + Supabase + Clerk + Stripe + Resend
stack: [next-js, supabase, clerk, stripe, resend]
authored_at: 2026-06-11
last_reviewed_at: 2026-06-11
---

## Conventions for this stack

These are the idioms the AI coding tool should follow when generating code. Each rule pins a current best-practice and names the deprecated pattern to avoid.

### Next.js 16
- **App Router only** — `app/` directory, NOT `pages/`.
- **Server Components by default.** Mark client components with `'use client'` at the top of the file.
- **Server Actions for mutations** when possible (forms, button-triggered writes). Reserve API routes for webhooks + third-party callbacks.
- Use `next/navigation` for `useRouter` / `usePathname` / `redirect()` — NOT `next/router` (removed in v15).
- Use `next/headers` `cookies()` and `headers()` from Server Components and Server Actions.
- `metadata` exports per route segment, NOT `next/head`.
- Image optimization via `next/image`.

### Supabase
- Use the `@supabase/ssr` package, NOT the deprecated `@supabase/auth-helpers-nextjs`.
- Create the **server client** in `lib/supabase/server.ts` using `createServerClient` with the `cookies()` helper from `next/headers`.
- Create the **browser client** in `lib/supabase/client.ts` using `createBrowserClient`.
- Type the client with `Database` generated via `supabase gen types typescript --linked > types/database.ts`.
- Migrations live in `supabase/migrations/*.sql`. Apply locally with `supabase db reset`.
- For row-level security (RLS): enable on every table; write policies for `select`, `insert`, `update`, `delete` separately.
- Reference users via `auth.uid()` in RLS policies — never read `user_id` from the request body directly.

### Clerk
- Use `@clerk/nextjs` v6 or later.
- Middleware lives in `middleware.ts` at the repo root (NOT `src/middleware.ts`).
- Use `clerkMiddleware()` (NOT the deprecated `authMiddleware()`).
- Protect routes with `auth.protect()` inside the middleware callback.
- Server-side: `const { userId } = await auth();` (note: `auth()` is async in v6+).
- Client-side: `useUser()`, `useAuth()` from `@clerk/nextjs`.
- For Supabase integration: pass the Clerk JWT as the Supabase access token via the JWT template feature.

### Stripe
- Use the `stripe` npm package v17 or later.
- Webhook handler at `app/api/webhooks/stripe/route.ts`.
- ALWAYS verify webhook signatures with `stripe.webhooks.constructEvent` using `STRIPE_WEBHOOK_SECRET`.
- For checkout: prefer Stripe Checkout Sessions (`stripe.checkout.sessions.create`) over building a custom Payment Intents flow unless you need `PaymentElement`.
- For subscriptions: use Stripe Billing primitives — `Customer`, `Subscription`, `Price`. Sync subscription status to Supabase via webhook events (`customer.subscription.updated`, `invoice.payment_succeeded`).
- NEVER expose the Stripe secret key client-side. Only the publishable key (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`) ships to the browser.

### Resend
- Use the `resend` npm package v4 or later.
- Send emails ONLY from server code (Server Actions, API routes, webhook handlers). Never expose the Resend API key client-side.
- Use React Email (`@react-email/components`) for email templates — they render to HTML server-side.
- Verify the sending domain in the Resend dashboard before going live.
- For transactional sends: `resend.emails.send({ from, to, subject, react })`.

### File layout (canonical)

```
app/
  (auth)/                  ← public routes (sign-in, sign-up)
  (dashboard)/             ← Clerk-protected routes
  api/
    webhooks/
      stripe/route.ts      ← Stripe webhook handler
      clerk/route.ts       ← Clerk webhook handler (user.created → Supabase row)
lib/
  supabase/
    server.ts              ← createServerClient
    client.ts              ← createBrowserClient
  stripe.ts                ← Stripe SDK singleton
  resend.ts                ← Resend SDK singleton
emails/                    ← React Email templates
types/
  database.ts              ← Supabase-generated types
middleware.ts              ← clerkMiddleware
```

### Env vars

This stack requires the following env vars in `.env.local`:

```
# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
CLERK_WEBHOOK_SECRET=whsec_...

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Stripe
STRIPE_SECRET_KEY=sk_test_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Resend
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=noreply@yourdomain.com
```

Get each key from:
- Clerk: `dashboard.clerk.com` → your app → API Keys + Webhooks
- Supabase: `supabase.com/dashboard` → your project → Project Settings → API
- Stripe: `dashboard.stripe.com` → Developers → API keys + Webhooks
- Resend: `resend.com/api-keys`
