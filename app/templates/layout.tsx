/**
 * `/templates` browse-page layout (audit 2026-07-01, M1).
 *
 * Exists solely to attach a per-section `<title>` and `<meta description>`
 * for the templates gallery. The gallery `page.tsx` is a Client Component
 * (needs hooks like `useUser`, `useRouter`) and Next.js only reads
 * `metadata` from Server Components — attaching it here on the layout
 * gives us the SSR-safe title without converting the page.
 *
 * The [id] subroute has its own dynamic `generateMetadata` in
 * `/app/templates/[id]/page.tsx`, which overrides this layout's title
 * on the detail view — same nesting semantics as any App Router
 * metadata inheritance.
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Templates — Crelude',
  description:
    'Explore pre-built technical blueprints for AI, SaaS, e-commerce, marketplaces, and more. Every template ships with a full stack, workflow diagram, and copy-ready build plan.',
  openGraph: {
    title: 'Templates — Crelude',
    description: 'Pre-built technical blueprints with stacks, diagrams, and build plans.',
  },
};

export default function TemplatesLayout({ children }: { children: ReactNode }) {
  return children;
}
