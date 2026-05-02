'use client';

import { useCallback, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { FileText, GitBranch } from 'lucide-react';
import dynamic from 'next/dynamic';
import { TextBlueprint } from '@/components/TextBlueprint';
import { ExportActions } from '@/components/ExportActions';
import { formatRelativeTime } from '@/lib/utils';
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
}

export function ResultTabs({ blueprint, onEditRegenerate }: ResultTabsProps) {
  const hasWorkflow =
    blueprint.workflow_json?.nodes?.length > 0;

  /** Base UI unmounts inactive tab panels by default — diagram DOM must be mounted before PNG capture. */
  const [activeTab, setActiveTab] = useState<'blueprint' | 'workflow'>('blueprint');

  const prepareDiagramCapture = useCallback(async () => {
    if (!hasWorkflow) return;
    setActiveTab('workflow');
  }, [hasWorkflow]);

  const metaLine = (
    <>
      Generated {formatRelativeTime(blueprint.created_at)} ·{' '}
      {blueprint.comfort_level === 'visual' ? 'Visual / No-Code' : 'Scripter / Low-Code'}
      &nbsp;·&nbsp;{blueprint.primary_goal === 'saas' ? 'Scalable SaaS' : 'Personal Tool'}
    </>
  );

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-full flex-col overflow-hidden">
      {/* Former title row: tabs + export */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <TabsList className="h-9">
          <TabsTrigger value="blueprint" className="gap-1.5 text-xs">
            <FileText className="w-3.5 h-3.5" />
            Text Blueprint
          </TabsTrigger>
          <TabsTrigger value="workflow" className="gap-1.5 text-xs" disabled={!hasWorkflow}>
            <GitBranch className="w-3.5 h-3.5" />
            Workflow Diagram
            {!hasWorkflow && <span className="ml-1 text-[10px] opacity-50">(N/A)</span>}
          </TabsTrigger>
        </TabsList>
        <ExportActions
          blueprint={blueprint}
          onEditRegenerate={onEditRegenerate}
          hasWorkflowDiagram={hasWorkflow}
          prepareDiagramCapture={prepareDiagramCapture}
          activeTab={activeTab}
        />
      </div>

      <TabsContent value="blueprint" className="mt-0 min-h-0 flex-1 overflow-y-auto">
        <div className="fade-in mx-auto w-full max-w-3xl px-6 py-6">
          <header className="min-w-0">
            <h1 className="truncate text-xl font-semibold leading-tight tracking-tight text-foreground">
              {blueprint.title}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">{metaLine}</p>
          </header>
          <Separator className="my-6" />
          <TextBlueprint
            markdown={blueprint.text_result}
            heroMetrics={blueprint.hero_metrics ?? null}
            architectAdvisory={blueprint.architect_advisory ?? null}
          />
        </div>
      </TabsContent>

      <TabsContent value="workflow" className="mt-0 min-h-0 flex-1 overflow-hidden">
        {hasWorkflow ? (
          <div className="h-full fade-in">
            <WorkflowDiagram graph={blueprint.workflow_json} />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No workflow diagram was generated.
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
