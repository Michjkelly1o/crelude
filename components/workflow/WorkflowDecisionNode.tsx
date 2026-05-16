'use client';

import { memo, useMemo } from 'react';
import { GitBranch } from 'lucide-react';
import { Position, type Node, type NodeProps } from '@xyflow/react';
import { cn } from '@/lib/utils';
import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import { WorkflowStackedHandles, workflowHandleStyle } from '@/components/workflow/workflow-node-handle';

export type WorkflowDecisionRfNode = Node<
  {
    label: string;
    subtext?: string;
    dependencySlots?: WorkflowDependencySlotId[];
  },
  'decision'
>;

/** Keep in sync with `DECISION_W` / `DECISION_H` in elk-port-utils.ts */
const DIAMOND = 240;

/** ~“Email Notification” length; soft cap without CSS ellipsis (trim at last space when possible). */
const DECISION_TITLE_MAX_CHARS = 36;

function clipDecisionTitle(raw: string): string {
  const t = raw.trim();
  if (t.length <= DECISION_TITLE_MAX_CHARS) return t;
  const slice = t.slice(0, DECISION_TITLE_MAX_CHARS);
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > 14) return slice.slice(0, lastSpace).trimEnd();
  return slice.trimEnd();
}

function WorkflowDecisionNodeInner({ data }: NodeProps<WorkflowDecisionRfNode>) {
  const title = useMemo(() => clipDecisionTitle(data.label ?? ''), [data.label]);

  const sides = ['n', 'e', 's', 'w'] as const;
  const positions = {
    n: Position.Top,
    e: Position.Right,
    s: Position.Bottom,
    w: Position.Left,
  } as const;

  return (
    <div
      className="relative flex items-center justify-center overflow-visible text-center"
      style={{ width: DIAMOND, height: DIAMOND }}
    >
      <div
        aria-hidden
        className="absolute bg-white shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]"
        style={{
          width: DIAMOND * 0.72,
          height: DIAMOND * 0.72,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%) rotate(45deg)',
          borderRadius: 10,
          border: '1px solid #e7e5e4',
        }}
      />

      <div className="relative z-10 flex max-w-[min(200px,85%)] flex-col items-center justify-center gap-2 px-5">
        <div
          className={cn(
            'inline-flex items-center gap-1 rounded-2xl border border-purple-200 bg-purple-50 py-0.5 pl-1.5 pr-2 text-xs font-medium text-purple-700',
            'dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-300'
          )}
        >
          <GitBranch className="size-3 shrink-0" strokeWidth={2} aria-hidden />
          Decision
        </div>
        <span className="max-h-[2.6rem] overflow-hidden whitespace-normal break-words text-center text-sm font-semibold leading-5 text-stone-800">
          {title}
        </span>
      </div>

      {sides.map((side) => (
        <WorkflowStackedHandles
          key={side}
          position={positions[side]}
          style={workflowHandleStyle(side)}
          targetId={`flow-in-${side}`}
          sourceId={`flow-out-${side}`}
          needTarget
          needSource
        />
      ))}
    </div>
  );
}

export const WorkflowDecisionNode = memo(WorkflowDecisionNodeInner);
WorkflowDecisionNode.displayName = 'WorkflowDecisionNode';
