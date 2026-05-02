import { describe, expect, it } from 'vitest';

import { repairWorkflowGraph } from '@/lib/workflow-repair';
import type { WorkflowGraph } from '@/lib/types';

function baseGraph(): WorkflowGraph {
  return {
    nodes: [
      {
        id: 'p1',
        position: { x: 0, y: 0 },
        data: { label: 'Ingest', subtext: 'Start' },
        type: 'input',
        role: 'primary',
      },
      {
        id: 't1',
        position: { x: 0, y: 0 },
        data: { label: 'Vercel', subtext: 'hosting' },
        type: 'default',
        role: 'tool',
      },
    ],
    edges: [],
  };
}

describe('repairWorkflowGraph', () => {
  it('leaves already-connected tools unchanged', () => {
    const g: WorkflowGraph = {
      ...baseGraph(),
      edges: [
        {
          id: 'd1',
          source: 't1',
          target: 'p1',
          kind: 'dependency',
          animated: false,
          label: null,
          dependency_slot: 'integration',
        },
      ],
    };
    const out = repairWorkflowGraph(g);
    expect(out.edges).toHaveLength(1);
  });

  it('adds dependency from orphan tool to a fallback primary', () => {
    const out = repairWorkflowGraph(baseGraph());
    const dep = out.edges.find(
      (e) => e.kind === 'dependency' && e.source === 't1' && e.target === 'p1'
    );
    expect(dep).toBeDefined();
    expect(dep?.dependency_slot).toBe('other');
  });
});
