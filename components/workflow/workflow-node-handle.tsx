'use client';

import type { CSSProperties } from 'react';
import { Handle, type Position } from '@xyflow/react';
import { cn } from '@/lib/utils';

/** Pixel offset from node edge to handle center (half 18px box + 4px gap). */
export const WORKFLOW_HANDLE_OUTSET = 13;

export function workflowHandleStyle(side: 'n' | 'e' | 's' | 'w'): CSSProperties {
  const o = WORKFLOW_HANDLE_OUTSET;
  switch (side) {
    case 'n':
      return { left: '50%', top: -o, transform: 'translate(-50%, -50%)' };
    case 's':
      return { left: '50%', bottom: -o, transform: 'translate(-50%, 50%)' };
    case 'w':
      return { left: -o, top: '50%', transform: 'translate(-50%, -50%)' };
    case 'e':
      return { right: -o, top: '50%', transform: 'translate(50%, -50%)' };
  }
}

/** Layout only — colors come from CSS vars + inline styles (beat RF defaults). */
const HANDLE_BOX =
  'pointer-events-auto z-10 flex size-[18px] shrink-0 items-center justify-center shadow-none';

type WorkflowNodeHandleProps = {
  type: 'source' | 'target';
  id: string;
  position: Position;
  style: CSSProperties;
  className?: string;
};

export function WorkflowNodeHandle({ type, id, position, style, className }: WorkflowNodeHandleProps) {
  /** Inline box so RF/base styles cannot flatten the puck to a bare dot. */
  const mergedStyle: CSSProperties = {
    ...style,
    width: 18,
    height: 18,
    minWidth: 18,
    minHeight: 18,
    boxSizing: 'border-box',
    backgroundColor: 'var(--workflow-handle-bg)',
    border: '1.5px solid var(--workflow-handle-border)',
    borderRadius: 5,
  };

  return (
    <Handle
      type={type}
      position={position}
      id={id}
      className={cn(HANDLE_BOX, className)}
      style={mergedStyle}
    >
      <span
        className="pointer-events-none size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: 'var(--workflow-handle-dot)' }}
        aria-hidden
      />
    </Handle>
  );
}

/** Two handles at the same visual spot (RF needs separate source/target ids). */
export function WorkflowStackedHandles({
  position,
  style,
  targetId,
  sourceId,
  needTarget,
  needSource,
}: {
  position: Position;
  style: CSSProperties;
  targetId: string;
  sourceId: string;
  needTarget: boolean;
  needSource: boolean;
}) {
  return (
    <>
      {needTarget ? (
        <WorkflowNodeHandle type="target" id={targetId} position={position} style={style} />
      ) : null}
      {needSource ? (
        <WorkflowNodeHandle type="source" id={sourceId} position={position} style={style} />
      ) : null}
    </>
  );
}
