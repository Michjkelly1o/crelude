'use client';

import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

/** Compact “ingredient” node: a concrete product (OpenAI, Supabase, …) feeding a primary step. */
export type WorkflowToolRfNode = Node<{ label: string; subtext?: string }, 'tool'>;

function WorkflowToolNodeInner({ data }: NodeProps<WorkflowToolRfNode>) {
  const sub = typeof data.subtext === 'string' ? data.subtext.trim() : '';

  return (
    <div className="relative flex w-[min(140px,100%)] min-w-[120px] flex-col items-center justify-center rounded-lg border border-primary/10 bg-muted px-3 py-3 text-center shadow-lg dark:border-primary/15 dark:bg-muted">
      <Handle
        type="source"
        position={Position.Top}
        id="dep-source"
        className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
      />
      <div className="flex flex-col items-center gap-0.5">
        <div className="text-xs font-semibold leading-tight text-foreground">{data.label}</div>
        {sub ? (
          <div className="line-clamp-2 text-xs leading-snug text-muted-foreground">{sub}</div>
        ) : null}
      </div>
    </div>
  );
}

export const WorkflowToolNode = memo(WorkflowToolNodeInner);
WorkflowToolNode.displayName = 'WorkflowToolNode';
