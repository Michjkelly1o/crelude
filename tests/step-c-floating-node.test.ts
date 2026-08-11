/**
 * Regression for Round-2 audit § 1.2 — Step C floating-node phases.
 *
 * The `stepCIntermediateSchema` superRefine MUST reject any
 * `type: 'process'` or `type: 'default'` node that ships with an empty
 * `tools_used` array. Without this guard the renderer drew labelled
 * phases with no logos and no decision branching, which read as
 * "incomplete blueprint" to the user.
 *
 * Pairs with the `inferRepairHint` pattern added in
 * `lib/ai/prompt-utils.ts` — the schema rejection's errorSummary string
 * triggers the recovery hint that tells the model exactly how to fix it.
 */
import { describe, expect, it } from 'vitest';

import { stepCIntermediateSchema } from '@/lib/pipeline/generate-blueprint';
import { buildRepairMessage } from '@/lib/ai/prompt-utils';

function nodeWith(overrides: Record<string, unknown>) {
  return {
    id: 'n_1',
    position: { x: 0, y: 0 },
    data: { label: 'Test Node', subtext: '' },
    type: 'process',
    tools_used: [],
    ...overrides,
  };
}

describe('stepCIntermediateSchema floating-node guard (audit § 1.2)', () => {
  it('REJECTS a process node with empty tools_used', () => {
    const result = stepCIntermediateSchema.safeParse({
      workflow_graph: {
        nodes: [
          nodeWith({ type: 'input', tools_used: [] }), // input is allowed empty
          nodeWith({ id: 'n_2', type: 'process', tools_used: [] }), // <- offender
          nodeWith({ id: 'n_3', type: 'output', tools_used: [] }), // output allowed empty
        ],
      },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((i) => i.message).join(' | ');
      // Must name the offender + give the model both recovery paths.
      expect(messages).toContain('n_2');
      expect(messages).toContain('tools_used');
    }
  });

  it('REJECTS a default node with empty tools_used (same rule applies)', () => {
    const result = stepCIntermediateSchema.safeParse({
      workflow_graph: {
        nodes: [
          nodeWith({ id: 'n_in', type: 'input', tools_used: [] }),
          nodeWith({ id: 'n_default', type: 'default', tools_used: [] }),
          nodeWith({ id: 'n_out', type: 'output', tools_used: [] }),
        ],
      },
    });
    expect(result.success).toBe(false);
  });

  it('ACCEPTS a decision node with empty tools_used — decisions never carry tools by contract', () => {
    const result = stepCIntermediateSchema.safeParse({
      workflow_graph: {
        nodes: [
          nodeWith({ id: 'n_in', type: 'input', tools_used: [] }),
          nodeWith({ id: 'n_decide', type: 'decision', tools_used: [] }),
          nodeWith({ id: 'n_out', type: 'output', tools_used: [] }),
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it('ACCEPTS input / output nodes with empty tools_used (entry/exit markers)', () => {
    const result = stepCIntermediateSchema.safeParse({
      workflow_graph: {
        nodes: [
          nodeWith({ id: 'n_in', type: 'input', tools_used: [] }),
          nodeWith({ id: 'n_out', type: 'output', tools_used: [] }),
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it('ACCEPTS a process node when at least one tool is present', () => {
    const result = stepCIntermediateSchema.safeParse({
      workflow_graph: {
        nodes: [
          nodeWith({ id: 'n_in', type: 'input', tools_used: [] }),
          nodeWith({
            id: 'n_proc',
            type: 'process',
            tools_used: [{ catalog_id: 'next-js', custom_name: null, slot: 'frontend' }],
          }),
          nodeWith({ id: 'n_out', type: 'output', tools_used: [] }),
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it('FLAGS multiple offenders separately so the model sees every fix it needs', () => {
    const result = stepCIntermediateSchema.safeParse({
      workflow_graph: {
        nodes: [
          nodeWith({ id: 'n_in', type: 'input', tools_used: [] }),
          nodeWith({ id: 'n_p1', type: 'process', tools_used: [] }),
          nodeWith({ id: 'n_p2', type: 'process', tools_used: [] }),
          nodeWith({ id: 'n_out', type: 'output', tools_used: [] }),
        ],
      },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      // Both offenders show up so the repair turn isn't a guessing game.
      const messages = result.error.issues.map((i) => i.message).join(' | ');
      expect(messages).toContain('n_p1');
      expect(messages).toContain('n_p2');
    }
  });
});

describe('inferRepairHint for the floating-node case', () => {
  it("includes the 'decision OR add a tool' recovery path in the repair message", () => {
    // Drive `inferRepairHint` indirectly through `buildRepairMessage` — the
    // errorSummary string mirrors what `formatZodIssues` would produce for
    // the schema rejection above.
    const repair = buildRepairMessage(
      '{"workflow_graph": {"nodes": []}}',
      'workflow_graph.nodes.1.tools_used: node "n_2" (type=process) must have at least one tool in tools_used',
    );
    expect(repair.role).toBe('user');
    // The hint must offer BOTH recovery paths so the model doesn't
    // arbitrarily pick one and re-fail the other way.
    expect(repair.content).toMatch(/tools_used/);
    expect(repair.content).toMatch(/decision/);
  });
});
