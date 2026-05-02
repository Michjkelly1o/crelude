'use client';

import { memo } from 'react';
import { LogIn, Settings, LogOut, GitBranch } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { BaseNode } from '@/components/base-node';
import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import { dependencySlotToHandleId } from '@/lib/workflow-contract';

/** React Flow node type for workflow steps (matches API `workflow_graph` node `type`). */
export type WorkflowRfNode = Node<
  { label: string; subtext?: string; dependencySlots?: WorkflowDependencySlotId[] },
  'input' | 'process' | 'output' | 'decision' | 'default'
>;

const nodeConfig = {
  input: {
    icon: LogIn,
    label: 'Input',
    badgeStyles:
      'border border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  process: {
    icon: Settings,
    label: 'Process',
    badgeStyles:
      'border border-orange-500/25 bg-orange-500/10 text-orange-800 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-300',
  },
  default: {
    icon: Settings,
    label: 'Process',
    badgeStyles:
      'border border-orange-500/25 bg-orange-500/10 text-orange-800 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-300',
  },
  output: {
    icon: LogOut,
    label: 'Output',
    badgeStyles:
      'border border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  decision: {
    icon: GitBranch,
    label: 'Decision',
    badgeStyles:
      'border border-purple-500/25 bg-purple-500/10 text-purple-800 dark:border-purple-500/35 dark:bg-purple-500/15 dark:text-purple-300',
  },
};

function WorkflowBaseNodeInner({ data, type }: NodeProps<WorkflowRfNode>) {
  const sub = typeof data.subtext === 'string' ? data.subtext.trim() : '';
  const slots = Array.isArray(data.dependencySlots) ? data.dependencySlots : [];
  const hasDeps = slots.length > 0;

  const config = nodeConfig[type as keyof typeof nodeConfig] || nodeConfig.process;
  const Icon = config.icon;

  return (
    <BaseNode className="w-[min(300px,100%)] min-w-[250px] overflow-visible border-primary/20 p-0 text-left">
      <Handle
        type="target"
        position={Position.Left}
        id="flow-target"
        className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
      />

      <div className="flex items-center border-b border-border bg-primary/3 px-3 py-2 dark:bg-primary/4">
        <div
          className={`flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${config.badgeStyles}`}
        >
          <Icon className="h-3 w-3" strokeWidth={2.5} aria-hidden />
          {config.label}
        </div>
      </div>

      <div className="flex flex-col gap-1 p-3 pb-2">
        <div className="text-sm leading-snug font-semibold text-foreground">{data.label}</div>
        {sub ? <div className="text-xs leading-relaxed text-muted-foreground">{sub}</div> : null}
      </div>

      {hasDeps ? (
        <div
          className="relative shrink-0 border-t border-border"
          aria-hidden
        >
          <span className='text-xs text-muted-foreground flex flex-col gap-1 p-2 pb-5'>Dependency</span>
          {slots.map((slot, i) => {
            const n = slots.length;
            const leftPct = n === 1 ? 50 : ((i + 1) / (n + 1)) * 100;
            return (
              <Handle
                key={slot}
                type="target"
                position={Position.Bottom}
                id={dependencySlotToHandleId(slot)}
                className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
                style={{ left: `${leftPct}%`, transform: 'translateX(-50%)' }}
              />
            );
          })}
        </div>
      ) : null}

      <Handle
        type="source"
        position={Position.Right}
        id="flow-source"
        className="!h-2.5 !w-2.5 !border-border !bg-gray-300"
        style={{ top: hasDeps ? '50%' : '50%' }}
      />
    </BaseNode>
  );
}

export const WorkflowBaseNode = memo(WorkflowBaseNodeInner);
WorkflowBaseNode.displayName = 'WorkflowBaseNode';
