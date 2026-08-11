/**
 * Dev-only gate (audit 2026-07-01, M2).
 *
 * Server Component wrapper used by /pdf-test, /n8n-scaffold-test,
 * /database-schema-test, and /dev/test-harness to 404 in production
 * so QA harnesses don't leak onto the live site.
 *
 * The check runs at request time on the server — production users
 * hit notFound() before any client code loads. Local dev builds have
 * NODE_ENV = 'development', so the routes stay functional for the
 * team.
 *
 * NOTE: this is DEFENSE IN DEPTH. Clerk's middleware already gates
 * every non-public route and would normally send anonymous visitors
 * to /sign-in — but relying only on Clerk means a signed-in user in
 * prod could still visit them. The env check makes them unreachable
 * for EVERYONE in prod.
 */
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

export function DevOnlyGate({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }
  return <>{children}</>;
}
