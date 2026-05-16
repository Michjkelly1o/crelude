'use client';

import { memo, useMemo, useState, type ReactNode } from 'react';
import { useTheme } from 'next-themes';
import { LogIn, Settings, LogOut, GitBranch } from 'lucide-react';
import { Position, type Node, type NodeProps } from '@xyflow/react';
import { cn } from '@/lib/utils';
import { buildStackLogoCandidates } from '@/lib/logo-url';
import { resolveToolMention } from '@/lib/catalog/lookup';
import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import { WorkflowStackedHandles, workflowHandleStyle } from '@/components/workflow/workflow-node-handle';

/** React Flow node type for workflow steps (matches API `workflow_graph` node `type`). */
export type WorkflowRfNode = Node<
  {
    label: string;
    subtext?: string;
    dependencySlots?: WorkflowDependencySlotId[];
    /** Tool nodes feeding this primary — used for dependency icons in the card. */
    dependencyTools?: { slot: WorkflowDependencySlotId; label: string; subtext?: string }[];
  },
  'input' | 'process' | 'output' | 'decision' | 'default'
>;

const nodeConfig = {
  input: {
    icon: LogIn,
    label: 'Input',
    badgeClass:
      'bg-green-50 border border-green-200 text-green-700 dark:bg-green-950/40 dark:border-green-800 dark:text-green-300',
  },
  process: {
    icon: Settings,
    label: 'Process',
    badgeClass:
      'bg-yellow-50 border border-yellow-200 text-yellow-700 dark:bg-yellow-950/40 dark:border-yellow-800 dark:text-yellow-300',
  },
  default: {
    icon: Settings,
    label: 'Process',
    badgeClass:
      'bg-yellow-50 border border-yellow-200 text-yellow-700 dark:bg-yellow-950/40 dark:border-yellow-800 dark:text-yellow-300',
  },
  output: {
    icon: LogOut,
    label: 'Output',
    badgeClass:
      'bg-blue-50 border border-blue-200 text-blue-700 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300',
  },
  decision: {
    icon: GitBranch,
    label: 'Decision',
    badgeClass:
      'bg-purple-50 border border-purple-200 text-purple-700 dark:bg-purple-950/40 dark:border-purple-800 dark:text-purple-300',
  },
};

function DependencyLogoTile({
  toolLabel,
  slot,
}: {
  toolLabel: string;
  slot: WorkflowDependencySlotId;
}) {
  const { resolvedTheme } = useTheme();
  const uiTheme = resolvedTheme === 'dark' ? 'dark' : 'light';
  const tool = useMemo(() => resolveToolMention(toolLabel), [toolLabel]);
  const site = (tool?.website ?? '').trim();
  const candidates = useMemo(
    () => buildStackLogoCandidates('', site, uiTheme),
    [site, uiTheme]
  );
  const [idx, setIdx] = useState(0);

  if (candidates.length > 0 && idx < candidates.length) {
    return (
      <div
        className="relative size-7 shrink-0 overflow-hidden rounded-[6px] border border-stone-200 bg-white"
        title={`${tool?.displayName ?? toolLabel} · ${slot}`}
      >
        <img
          src={candidates[idx]}
          alt=""
          className="pointer-events-none absolute inset-0 size-full object-cover"
          onError={() => setIdx((k) => k + 1)}
        />
      </div>
    );
  }

  return (
    <div
      className="flex size-7 shrink-0 items-center justify-center rounded-[6px] border border-stone-200 bg-stone-50 text-2xs font-semibold uppercase text-stone-500"
      title={slot}
    >
      {slot.slice(0, 2)}
    </div>
  );
}

function WorkflowBaseNodeInner({ data, type }: NodeProps<WorkflowRfNode>) {
  const sub = typeof data.subtext === 'string' ? data.subtext.trim() : '';
  const slots = Array.isArray(data.dependencySlots) ? data.dependencySlots : [];
  const depTools = Array.isArray(data.dependencyTools) ? data.dependencyTools : [];
  const hasDeps = slots.length > 0;
  const showDependencyRow = depTools.length > 0 || hasDeps;

  const config = nodeConfig[type as keyof typeof nodeConfig] || nodeConfig.process;
  const Icon = config.icon;

  const kind = type as keyof typeof nodeConfig;
  const isInput = kind === 'input';
  const isOutput = kind === 'output';
  const isProcessLike = kind === 'process' || kind === 'default';

  const renderFlowHandles = (): ReactNode => {
    const parts: ReactNode[] = [];

    const needsTargetN = isProcessLike || isOutput || isInput;
    const needsTargetE = isProcessLike || isInput;
    const needsTargetS = isProcessLike || isOutput || isInput;
    const needsTargetW = isProcessLike || isOutput;

    const needsSourceN = isProcessLike || isInput;
    const needsSourceE = isProcessLike || isInput;
    const needsSourceS = isProcessLike || isInput;
    const needsSourceW = isProcessLike;

    if (needsTargetN || needsSourceN) {
      parts.push(
        <WorkflowStackedHandles
          key="n"
          position={Position.Top}
          style={workflowHandleStyle('n')}
          targetId="flow-in-n"
          sourceId="flow-out-n"
          needTarget={needsTargetN}
          needSource={needsSourceN}
        />
      );
    }

    if (needsTargetE || needsSourceE) {
      parts.push(
        <WorkflowStackedHandles
          key="e"
          position={Position.Right}
          style={workflowHandleStyle('e')}
          targetId="flow-in-e"
          sourceId="flow-out-e"
          needTarget={needsTargetE}
          needSource={needsSourceE}
        />
      );
    }

    if (needsTargetS || needsSourceS) {
      parts.push(
        <WorkflowStackedHandles
          key="s"
          position={Position.Bottom}
          style={workflowHandleStyle('s')}
          targetId="flow-in-s"
          sourceId="flow-out-s"
          needTarget={needsTargetS}
          needSource={needsSourceS}
        />
      );
    }

    if (needsTargetW || needsSourceW) {
      parts.push(
        <WorkflowStackedHandles
          key="w"
          position={Position.Left}
          style={workflowHandleStyle('w')}
          targetId="flow-in-w"
          sourceId="flow-out-w"
          needTarget={needsTargetW}
          needSource={needsSourceW}
        />
      );
    }

    return <>{parts}</>;
  };

  return (
    <div className="relative w-[min(280px,100%)] min-w-[250px] overflow-visible rounded-[24px] border border-stone-200 bg-stone-100 p-1 text-left shadow-none">
      <div className="flex w-full items-center justify-start px-3 py-1">
        <div
          className={cn(
            'inline-flex items-center gap-1 rounded-2xl py-0.5 pl-1.5 pr-2 text-left text-xs font-medium tracking-normal',
            config.badgeClass
          )}
        >
          <Icon className="size-3 shrink-0" strokeWidth={2} aria-hidden />
          {config.label}
        </div>
      </div>

      <div
        className={cn(
          'flex w-full flex-col rounded-[20px] border border-stone-200 bg-white text-left shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
          showDependencyRow ? 'gap-3 p-4' : 'gap-0 p-4'
        )}
      >
        <div className="flex min-h-0 flex-col items-start gap-1.5 text-left">
          <div className="text-left text-sm font-semibold leading-5 tracking-normal text-stone-800">
            {data.label}
          </div>
          {sub ? (
            <div className="line-clamp-2 text-left text-xs font-medium leading-4 text-[#6a7282]" title={sub}>
              {sub}
            </div>
          ) : null}
        </div>

        {showDependencyRow ? (
          <>
            <div className="flex w-full items-center gap-0">
              <div className="h-px flex-1 bg-stone-200" aria-hidden />
            </div>
            <div className="flex flex-col items-start gap-2 text-left">
              <p className="text-left text-xs font-medium leading-4 text-[#6a7282]">Dependencies</p>
              {depTools.length > 0 ? (
                <div className="flex flex-wrap justify-start gap-2">
                  {depTools.map((d) => (
                    <DependencyLogoTile key={d.slot} toolLabel={d.label} slot={d.slot} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap justify-start gap-1">
                  {slots.map((slot) => (
                    <span
                      key={slot}
                      className="rounded bg-stone-100 px-1.5 py-0.5 text-2xs capitalize text-stone-600"
                    >
                      {slot}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      {renderFlowHandles()}
    </div>
  );
}

export const WorkflowBaseNode = memo(WorkflowBaseNodeInner);
WorkflowBaseNode.displayName = 'WorkflowBaseNode';
