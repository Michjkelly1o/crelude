/** Dev-only harness — 404 in production. See lib/dev-only.tsx. */
import { DevOnlyGate } from '@/lib/dev-only';
import type { ReactNode } from 'react';

export default function Layout({ children }: { children: ReactNode }) {
  return <DevOnlyGate>{children}</DevOnlyGate>;
}
