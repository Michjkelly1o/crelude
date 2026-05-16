'use client';

import { useCallback, useState } from 'react';
import { Tabs } from '@/components/ui/tabs';
import { FileText, GitBranch } from 'lucide-react';
import dynamic from 'next/dynamic';
import { TextBlueprint } from '@/components/TextBlueprint';
import { ExportActions } from '@/components/ExportActions';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { DeleteBlueprintModal } from '@/components/ui/delete-blueprint-modal';
import { RenameBlueprintModal } from '@/components/ui/rename-blueprint-modal';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { Blueprint } from '@/lib/types';

// Dynamically import WorkflowDiagram to avoid SSR issues with React Flow
const WorkflowDiagram = dynamic(
  () => import('@/components/WorkflowDiagram').then((m) => m.WorkflowDiagram),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
        Loading diagram…
      </div>
    ),
  }
);

interface ResultTabsProps {
  blueprint: Blueprint;
  onEditRegenerate: () => void;
  onStar: (id: string, isStarred: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function ResultTabs({
  blueprint,
  onEditRegenerate,
  onStar,
  onRename,
  onDelete,
}: ResultTabsProps) {
  const hasWorkflow =
    blueprint.workflow_json?.nodes?.length > 0;

  /** Base UI unmounts inactive tab panels by default — diagram DOM must be mounted before PNG capture. */
  const [activeTab, setActiveTab] = useState<'blueprint' | 'workflow'>('blueprint');
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const prepareDiagramCapture = useCallback(async () => {
    if (!hasWorkflow) return;
    setActiveTab('workflow');
  }, [hasWorkflow]);

  /** Diagram fills the panel; chrome floats so the dot grid shows through (not a solid bar). */
  const isWorkflowCanvasView = activeTab === 'workflow' && hasWorkflow;

  const tabPicker = (
    <Tabs
      tabs={[
        { value: 'blueprint', label: 'Text blueprint', icon: FileText },
        { value: 'workflow', label: 'Workflow', icon: GitBranch },
      ]}
      value={activeTab}
      onChange={(v) => {
        if (v === 'workflow' && !hasWorkflow) return;
        setActiveTab(v as 'blueprint' | 'workflow');
      }}
    />
  );

  const exportBar = (
    <ExportActions
      blueprint={blueprint}
      onEditRegenerate={onEditRegenerate}
      hasWorkflowDiagram={hasWorkflow}
      prepareDiagramCapture={prepareDiagramCapture}
      activeTab={activeTab}
      isPinned={blueprint.is_starred}
      onPin={() => onStar(blueprint.id, !blueprint.is_starred)}
      onRename={() => setRenameOpen(true)}
      onDelete={() => setDeleteOpen(true)}
    />
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {isWorkflowCanvasView ? (
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div className="absolute inset-0 z-0 min-h-0">
            <WorkflowDiagram graph={blueprint.workflow_json} />
          </div>
          <div
            className={cn(
              'relative z-10 flex w-full min-w-0 flex-wrap items-center justify-between gap-3 px-6 py-4',
              'bg-transparent pointer-events-none'
            )}
          >
            <div className="pointer-events-auto min-w-0">{tabPicker}</div>
            <div className="pointer-events-auto shrink-0">{exportBar}</div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-stone-25 px-6 py-4">
            {tabPicker}
            {exportBar}
          </div>

          <div className="mt-0 min-h-0 flex-1 overflow-y-auto bg-stone-25">
            {activeTab === 'blueprint' && (
              <div className="fade-in mx-auto w-full max-w-[800px] px-6 py-6">
                <header className="flex min-w-0 gap-4">
                  <FeaturedIcon icon={FileText} type="md" className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <h1 className="truncate text-2xl font-semibold leading-8 tracking-normal text-stone-800">
                      {blueprint.title}
                    </h1>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium leading-5 text-[#6a7282]">
                      <span>Generated {formatRelativeTime(blueprint.created_at)}</span>
                      <span className="text-[#6a7282]" aria-hidden>
                        -
                      </span>
                      <span>
                        {blueprint.comfort_level === 'visual' ? 'Visual / No-Code' : 'Scripter / Low-Code'}
                      </span>
                      <span className="text-[#6a7282]" aria-hidden>
                        -
                      </span>
                      <span>{blueprint.primary_goal === 'saas' ? 'Scalable SaaS' : 'Personal Tool'}</span>
                    </p>
                  </div>
                </header>
                <div className="my-6 h-px w-full bg-border" aria-hidden />
                <TextBlueprint
                  markdown={blueprint.text_result}
                  heroMetrics={blueprint.hero_metrics ?? null}
                  architectAdvisory={blueprint.architect_advisory ?? null}
                />
              </div>
            )}

            {activeTab === 'workflow' && (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No workflow diagram was generated.
              </div>
            )}
          </div>
        </>
      )}

      <DeleteBlueprintModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => onDelete(blueprint.id)}
      />

      <RenameBlueprintModal
        open={renameOpen}
        currentTitle={blueprint.title}
        onClose={() => setRenameOpen(false)}
        onConfirm={(newTitle) => onRename(blueprint.id, newTitle)}
      />

    </div>
  );
}
