import { describe, expect, it } from 'vitest';

import { validateStep4WorkflowToolAlignment } from '@/lib/catalog/validate-step4-graph';
import type { WorkflowGraph } from '@/lib/types';

function graphForStack(
  toolLabels: { id: string; label: string }[]
): WorkflowGraph {
  return {
    nodes: [
      {
        id: 'p1',
        position: { x: 0, y: 0 },
        data: { label: 'Step', subtext: 'primary' },
        type: 'input',
        role: 'primary',
      },
      ...toolLabels.map((t) => ({
        id: t.id,
        position: { x: 0, y: 0 } as const,
        data: { label: t.label, subtext: 'tool' },
        type: 'default' as const,
        role: 'tool' as const,
      })),
    ],
    edges: [],
  };
}

describe('validateStep4WorkflowToolAlignment', () => {
  it('is vacuous for invalid requests', () => {
    const r = validateStep4WorkflowToolAlignment({
      isValid: false,
      raw: {},
      workflow: null,
    });
    expect(r).toEqual({ ok: true });
  });

  it('passes when canonical_stack ids match tool labels (via resolver)', () => {
    const stack = ['next-js', 'vercel'] as const;
    const g = graphForStack([
      { id: 't1', label: 'Next.js' },
      { id: 't2', label: 'Vercel' },
    ]);
    const r = validateStep4WorkflowToolAlignment({
      isValid: true,
      raw: {},
      workflow: g,
      canonicalStack: [...stack],
    });
    expect(r).toEqual({ ok: true });
  });

  it('fails when a tool label is not in the stack', () => {
    const g = graphForStack([{ id: 't1', label: 'Next.js' }]);
    const r = validateStep4WorkflowToolAlignment({
      isValid: true,
      raw: {},
      workflow: g,
      canonicalStack: ['vercel'],
    });
    expect(r.ok).toBe(false);
  });

  it('passes for custom stack entry when label matches name', () => {
    const custom = {
      is_custom: true as const,
      name: 'ACME Niche',
      category: 'ai_and_llms' as const,
      website: 'https://example.com',
      reason: 'Specialized RAG for domain X.',
    };
    const g = graphForStack([{ id: 't1', label: 'ACME Niche' }]);
    const r = validateStep4WorkflowToolAlignment({
      isValid: true,
      raw: {},
      workflow: g,
      canonicalStack: [custom],
    });
    expect(r).toEqual({ ok: true });
  });
});
