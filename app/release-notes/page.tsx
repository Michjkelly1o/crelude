import type { Metadata } from 'next';
import { LegalLayout } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Release Notes — Crelude',
  description: 'What we changed in Crelude — new features, fixes, and improvements.',
};

/**
 * Release notes follow the same shape as Privacy/Terms so they share the
 * `LegalLayout` TOC + typography. Add each new release as a NEW section at
 * the TOP of the array (newest first). Convention for id:
 *   `v{major}-{minor}-{patch}` or `v{yyyy}-{mm}-{dd}` for date-versioned
 *   releases. TOC scrolls to `#{id}` on click, and the ids are the URL
 *   anchor a share link can point at.
 */
const sections = [
  {
    id: 'v2026-07-14',
    heading: 'v2026-07-14 · Shareable blueprints + Help center',
    content: (
      <>
        <p>The share pipeline is now round-tripping end-to-end, the app rebranded to Crelude, and the profile dropdown grew a proper Help section.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong className="font-semibold text-foreground">Shareable blueprint links.</strong> Any blueprint can now be published to a public URL from the Share button. Anyone with the link can view it read-only; signed-in visitors can duplicate the blueprint into their own account with one click.</li>
          <li><strong className="font-semibold text-foreground">Shared blueprints dashboard.</strong> A new page under the profile dropdown (Profile → Shared blueprints) lists every link you&apos;ve published, with copy-link and revoke-link actions per row.</li>
          <li><strong className="font-semibold text-foreground">Help section.</strong> Profile dropdown now has an expandable Help menu grouping Terms &amp; Privacy, Release notes, and Help center in one place.</li>
          <li><strong className="font-semibold text-foreground">Rebranded to Crelude.</strong> The app is now Crelude everywhere in the UI — page titles, share cards, favicons, and rejection copy all read as one product.</li>
          <li><strong className="font-semibold text-foreground">Theme-aware logo + favicon.</strong> The mark swaps between light and dark variants based on your theme (Safari + Firefox honor the OS theme for the favicon too; Chrome shows the light variant).</li>
        </ul>
      </>
    ),
  },
  {
    id: 'v2026-07-08',
    heading: 'v2026-07-08 · n8n scaffold polish',
    content: (
      <>
        <p>Templates with multiple n8n primaries all show scaffolds now, and the modal chrome is tighter across the board.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong className="font-semibold text-foreground">All n8n primaries clickable in templates.</strong> Previously only the &quot;flagship&quot; n8n node in each template opened the modal. Every primary node with an n8n dependency now has its own hand-authored scaffold — 3 new scaffolds shipped: publish fanout (T7), per-language fanout with retry (T9), and monthly-cycle fetch (T15).</li>
          <li><strong className="font-semibold text-foreground">Alert repositioned.</strong> The &quot;Base Scaffold Generated&quot; notice moved out of the modal header and now sits directly above the JSON snippet where the guidance is relevant.</li>
          <li><strong className="font-semibold text-foreground">Concise copy.</strong> Both the n8n modal and the AI Prompts modal alerts trimmed to one line each.</li>
          <li><strong className="font-semibold text-foreground">Featured icon on sub-workflow rows.</strong> Sub-workflows in the anchor list now use the standard FeaturedIcon tile so the modal reads as one design system.</li>
          <li><strong className="font-semibold text-foreground">No more &quot;No scaffold authored&quot; error.</strong> The lightning ⚡ badge on primary cards only appears on nodes with actual scaffold content — you can&apos;t click into an empty state anymore.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'v2026-07-01',
    heading: 'v2026-07-01 · Public browse + audit fixes',
    content: (
      <>
        <p>The app opened up: anonymous visitors can browse the landing page, templates gallery, and template details without an account. Signing in is only required when you go to create or save.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong className="font-semibold text-foreground">Anonymous browse mode.</strong> Landing page, /templates, and every /templates/[id] page are now public. Wrong URLs finally show the friendly 404 page.</li>
          <li><strong className="font-semibold text-foreground">Sign-in prompt on protected actions.</strong> Anonymous visitors clicking Generate, Save Template, or Duplicate get a friendly &quot;Sign in to continue&quot; modal instead of a raw 401 error.</li>
          <li><strong className="font-semibold text-foreground">Sidebar CTA for anonymous.</strong> The profile slot in the sidebar becomes a &quot;Sign in&quot; button when nobody&apos;s logged in.</li>
          <li><strong className="font-semibold text-foreground">Per-template SEO metadata.</strong> Each of the 20 templates now has its own page title + Open Graph card, so link previews in Slack / iMessage / Twitter render distinctively.</li>
          <li><strong className="font-semibold text-foreground">robots.txt + sitemap.xml + favicon.</strong> Search engines get proper guidance; browser tabs show a real icon.</li>
          <li><strong className="font-semibold text-foreground">Account-delete safeguard.</strong> Deleting your account now requires typing your email — defense-in-depth against accidental clicks.</li>
        </ul>
      </>
    ),
  },
];

export default function ReleaseNotesPage() {
  return (
    <LegalLayout
      title="Release Notes"
      lastUpdated="Last Updated: July 14, 2026"
      intro="A running log of what changed in Crelude. Newest releases at the top; older entries stay for the record. Click any release to expand or collapse it."
      sections={sections}
      contentId="release-notes-content"
      variant="accordion"
      icon="sparkles"
    />
  );
}
