'use client';

/**
 * Synthetic React Flow node — "Project Database Schema" — the canvas entry
 * point for the Database Schema Generation feature (spec § 8.5, "Option 2").
 *
 * Not produced by the LLM. Injected client-side by `WorkflowDiagram` when
 * `blueprint.requires_database === true` AND `resolveSchemaCapability` returns
 * a hit. ELK never sees this node; it's positioned manually above the
 * top-most ELK-laid row after layout finishes.
 *
 * `data` carries:
 *   - `capabilityTag` — drives the badge labels (SQL/Prisma vs Rules/JSON etc.)
 *   - `isFetching`    — when true, swap the icon to `Loader2` and dim/disable
 *                       the node so the user can't double-trigger the fetch
 *   - `onActivate`    — invoked on click and on Enter/Space keypress
 *
 * Styling intent: contrasts visibly with the standard workflow node (dark
 * surface, accent border) without breaking the existing visual rhythm. Uses
 * existing CSS tokens — works in light + dark automatically.
 */

import { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { Database, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { SchemaCapabilityTag } from '@/lib/catalog/database-schema-capabilities';

// Use a `type` alias (not `interface`) so this satisfies the React Flow
// generic constraint `extends Record<string, unknown>` — interfaces require
// an explicit index signature, type aliases don't.
export type WorkflowDatabaseSchemaNodeData = {
  capabilityTag: SchemaCapabilityTag;
  toolDisplayName: string;
  isFetching: boolean;
  onActivate: () => void;
};

export type WorkflowDatabaseSchemaRfNode = Node<WorkflowDatabaseSchemaNodeData, 'database_schema'>;

const BADGE_LABELS: Record<SchemaCapabilityTag, [string, string]> = {
  'schema-sql': ['SQL', 'Prisma'],
  'schema-nosql': ['Rules', 'JSON'],
  'schema-custom': ['Schema', 'JSON'],
};

function WorkflowDatabaseSchemaNodeInner({ data }: NodeProps<WorkflowDatabaseSchemaRfNode>) {
  const { capabilityTag, toolDisplayName, isFetching, onActivate } = data;
  const [badgeA, badgeB] = BADGE_LABELS[capabilityTag];

  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (isFetching) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate();
    }
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={(props) => (
            <button
              type="button"
              {...props}
              onClick={isFetching ? undefined : onActivate}
              onKeyDown={handleKeyDown}
              disabled={isFetching}
              aria-label={isFetching ? 'Generating database schema…' : 'View project database schema'}
              className={cn(
                'group relative w-[300px] cursor-pointer rounded-[20px] border bg-card p-4 text-left transition-all',
                'border-border hover:border-foreground/30 hover:shadow-[0px_4px_20px_-4px_rgba(0,0,0,0.1)]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                isFetching && 'pointer-events-none opacity-60',
              )}
            >
            <div className="flex items-start gap-3">
              {/* Shared `<FeaturedIcon>` (sm — 40px) so this node's icon
                  affordance matches the rest of the app: section icons
                  in `ResultTabs`, the AI Prompts / DB Schema / n8n
                  modal headers, etc. Loading swaps to a spinning Loader2
                  via `iconClassName`. */}
              <FeaturedIcon
                icon={isFetching ? Loader2 : Database}
                type="sm"
                iconClassName={isFetching ? 'animate-spin' : undefined}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold leading-5 text-foreground">
                  Project Database Schema
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {toolDisplayName}
                </div>
              </div>
            </div>

              <div className="mt-3 flex items-center gap-1.5">
                <CapabilityBadge label={badgeA} />
                <CapabilityBadge label={badgeB} />
              </div>
            </button>
          )}
        />
        <TooltipContent side="top">
          {isFetching ? 'Generating…' : 'Click to view database schema'}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function CapabilityBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-muted px-1.5 py-0.5 text-2xs font-medium text-emphasis-muted">
      {label}
    </span>
  );
}

export const WorkflowDatabaseSchemaNode = memo(WorkflowDatabaseSchemaNodeInner);
WorkflowDatabaseSchemaNode.displayName = 'WorkflowDatabaseSchemaNode';

/** Approximate render dims — used by WorkflowDiagram to position the node manually after ELK. */
export const DATABASE_SCHEMA_NODE_W = 300;
export const DATABASE_SCHEMA_NODE_H = 124;
