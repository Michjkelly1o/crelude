/**
 * Sanity Studio mount — /studio (and every sub-path).
 *
 * `[[...tool]]` catches every path under /studio so the Studio's own
 * client-side router owns navigation. `NextStudio` renders the full
 * Studio from `sanity.config.ts`.
 *
 * This route bypasses the app's normal chrome (Clerk, sidebar, theme) —
 * the Studio has its own UI + its own auth (you log into Sanity,
 * separate from Clerk).
 *
 * `force-dynamic` (not force-static) so the build never tries to
 * prerender the Studio — it renders on request, and only works once the
 * Sanity env vars are set. Until then, visiting /studio shows a friendly
 * "configure Sanity" note instead of crashing.
 */
import { NextStudio } from 'next-sanity/studio';
import config from '@/sanity.config';
import { isSanityConfigured } from '@/sanity/env';

export const dynamic = 'force-dynamic';

export { metadata, viewport } from 'next-sanity/studio';

export default function StudioPage() {
  if (!isSanityConfigured) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, sans-serif',
          padding: 24,
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
            Sanity not configured yet
          </h1>
          <p style={{ color: '#666', lineHeight: 1.5 }}>
            Add <code>NEXT_PUBLIC_SANITY_PROJECT_ID</code> and{' '}
            <code>NEXT_PUBLIC_SANITY_DATASET</code> to <code>.env.local</code>,
            then restart the dev server. The Studio will load here.
          </p>
        </div>
      </div>
    );
  }
  return <NextStudio config={config} />;
}
