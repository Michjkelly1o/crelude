'use client';

import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import { dependencySlotToHandleId } from '@/lib/workflow-contract';

export type WorkflowDecisionRfNode = Node<
  { label: string; subtext?: string; dependencySlots?: WorkflowDependencySlotId[] },
  'decision'
>;

/** Size of the diamond shape (keep in sync with Dagre node dimensions in WorkflowDiagram.tsx). */
const DIAMOND_SIZE = 120;

function WorkflowDecisionNodeInner({ data }: NodeProps<WorkflowDecisionRfNode>) {
  const sub = typeof data.subtext === 'string' ? data.subtext.trim() : '';
  const slots = Array.isArray(data.dependencySlots) ? data.dependencySlots : [];
  const hasDeps = slots.length > 0;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: DIAMOND_SIZE, height: DIAMOND_SIZE }}
    >
      {/* Diamond background */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background: 'var(--workflow-decision-bg, oklch(0.25 0.06 290))',
          border: '2px solid var(--workflow-decision-border, oklch(0.65 0.18 290))',
          transform: 'rotate(45deg)',
          borderRadius: 6,
        }}
      />

      {/* Content — rotated back */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-0.5 px-3 text-center">
        <span
          className="text-[10px] font-bold uppercase tracking-widest"
          style={{ color: 'var(--workflow-decision-accent, oklch(0.78 0.15 290))' }}
        >
          Decision
        </span>
        <span className="text-xs font-semibold leading-tight text-foreground">{data.label}</span>
        {sub ? (
          <span className="mt-0.5 text-[10px] leading-tight text-muted-foreground">{sub}</span>
        ) : null}
      </div>

      {/* Flow handles */}
      <Handle
        type="target"
        position={Position.Left}
        id="flow-target"
        className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
        style={{ left: -5 }}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="flow-source"
        className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
        style={{ right: -5 }}
      />

      {/* Dependency handles on the bottom (if tools connect to this decision step) */}
      {hasDeps &&
        slots.map((slot, i) => {
          const n = slots.length;
          const leftPct = n === 1 ? 50 : ((i + 1) / (n + 1)) * 100;
          return (
            <Handle
              key={slot}
              type="target"
              position={Position.Bottom}
              id={dependencySlotToHandleId(slot)}
              className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
              style={{ bottom: -5, left: `${leftPct}%`, transform: 'translateX(-50%)' }}
            />
          );
        })}
    </div>
  );
}

export const WorkflowDecisionNode = memo(WorkflowDecisionNodeInner);
WorkflowDecisionNode.displayName = 'WorkflowDecisionNode';
