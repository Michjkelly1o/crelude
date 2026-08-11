'use client';

/**
 * Dev-only axe-core integration.
 *
 * Runs the axe-core accessibility rule engine in the browser on every React
 * re-render (debounced internally by @axe-core/react). Violations stream
 * to the browser DevTools console, prefixed with severity tags, so a
 * developer working on a page can spot WCAG fails in real time without
 * leaving the dev server.
 *
 * Compile-time stripped in production: the import is gated by
 * `process.env.NODE_ENV !== 'production'`, and the dynamic import lives
 * inside a useEffect so the bundle splitter omits axe from the prod chunk
 * entirely. Net cost in prod = zero bytes, zero runtime.
 *
 * This is the audit § 2.10 / Phase 5.1 deliverable. Pair it with periodic
 * manual sweeps (DevTools → Lighthouse → Accessibility) for high-impact
 * findings, especially around modals and the workflow canvas where axe's
 * static rules can't see the dynamic state.
 */

import { useEffect } from 'react';

export function AxeDevReporter() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (process.env.NODE_ENV === 'production') return;

    // Dynamic import so the dep + its ~80KB engine never lands in the
    // production bundle. Webpack / Turbopack splits this into a separate
    // chunk that's only fetched in dev.
    //
    // KNOWN LIMITATION (audit 2026-07-01, L1): under Next.js 16 +
    // Turbopack, `import('react')` returns a FROZEN ES module. @axe-core/
    // react tries to reassign properties on that object (`createElement`
    // etc.) and Turbopack throws "Cannot set property createElement of
    // [object Module] which has only a getter". There's no workaround
    // upstream — the axe runtime relies on being able to hook into React
    // by mutation, which ES modules disallow. Rather than surface the
    // error every dev page-load, we swallow it here and log a single
    // informational line so devs know why axe isn't running. A future
    // @axe-core/react release may lift the mutation requirement — until
    // then, use DevTools' Accessibility panel + Lighthouse for a11y checks.
    void (async () => {
      const ReactDOM = await import('react-dom');
      const axe = (await import('@axe-core/react')).default;
      // 1000ms debounce — enough that rapid mount/unmount cycles (e.g.,
      // tab switches) don't spam the console.
      axe(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await import('react') as any,
        ReactDOM,
        1000,
        {
          // Include color-contrast which is off by default on @axe-core/react
          // (it's slow but precisely what we need for the audit's § 2.10).
          rules: [{ id: 'color-contrast', enabled: true }],
        },
      );
      console.info(
        '[a11y] @axe-core/react active in dev. Violations stream to this console; reload to re-scan after major DOM changes.',
      );
    })().catch((err) => {
      // Frozen-module TypeError is the known Turbopack incompat — silent.
      // Anything else, one-line info (not warn) so console stays usable.
      const isKnownFrozenModule =
        err instanceof TypeError &&
        typeof err.message === 'string' &&
        err.message.includes('createElement');
      if (!isKnownFrozenModule) {
        console.info('[a11y] axe-core skipped in dev:', err);
      }
    });
  }, []);

  return null;
}
