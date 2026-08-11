'use client';

// Figma Node: 1626-8662 — outer border stone-200 p-1 rounded-24 gap-1;
// head: white, border stone-200, shadow 10px, p-5 rounded-20, chevron in secondary icon button;
// body: border stone-200, p-5 rounded-20, gap-4 between sprint blocks.
//
// Each sprint renders as a tree: phase groups (collapsible, open by default)
// each holding its task list. A phase label folds in the canonical-stack tool
// that powers it, so the build plan stays consistent with the workflow diagram.

import * as React from "react";
import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonInnerVariants, buttonVariants } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";
import {
  TreeProvider,
  TreeView,
  TreeNode,
  TreeNodeTrigger,
  TreeNodeContent,
  TreeExpander,
  TreeLabel,
} from "@/components/ui/tree";

/**
 * One task group inside a sprint. `label` is the phase name — with its tool
 * folded in when a canonical-stack tool powers the phase. `label: null` means
 * ungrouped (legacy blueprints / model drift) — rendered as a flat task list.
 */
export type MvpTaskGroup = {
  label: string | null;
  tasks: string[];
};

export type MvpSprint = {
  title: string;
  groups: MvpTaskGroup[];
};

interface MvpTimeAccordionProps {
  estimatedTime: string;
  sprints: MvpSprint[];
  defaultOpen?: boolean;
  className?: string;
}

export function MvpTimeAccordion({
  estimatedTime,
  sprints,
  defaultOpen = true,
  className,
}: MvpTimeAccordionProps) {
  return (
    <AccordionPrimitive.Root
      defaultValue={defaultOpen ? ["time-to-mvp"] : []}
      className={cn(
        "flex w-full flex-col items-start gap-1 overflow-hidden rounded-[24px] border border-border p-1",
        className
      )}
    >
      <AccordionPrimitive.Item value="time-to-mvp" className="flex w-full flex-col gap-1">
        <AccordionPrimitive.Header className="w-full">
          <AccordionPrimitive.Trigger
            className="group/trigger flex w-full cursor-pointer items-center gap-4 overflow-hidden rounded-[20px] border border-border bg-card p-5 text-left shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] outline-none"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-left tracking-normal">
              <p className="w-full text-sm font-medium leading-5 text-muted-foreground">
                Estimated build time
              </p>
              <p className="w-full text-xl font-semibold leading-7 text-foreground">{estimatedTime}</p>
            </div>

            <span
              className={cn(
                buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
              )}
            >
              <span
                className={cn(
                  buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
                )}
              >
                <ChevronDown className="size-4 text-foreground group-aria-expanded/trigger:hidden" />
                <ChevronUp className="hidden size-4 text-foreground group-aria-expanded/trigger:block" />
              </span>
            </span>
          </AccordionPrimitive.Trigger>
        </AccordionPrimitive.Header>

        <AccordionPrimitive.Panel className="w-full overflow-hidden data-open:animate-accordion-down data-closed:animate-accordion-up">
          <div className="h-(--accordion-panel-height) data-ending-style:h-0 data-starting-style:h-0">
            <div className="flex w-full flex-col gap-4 overflow-hidden rounded-[20px] border border-border p-5">
              {sprints.map((sprint, sprintIdx) => (
                <React.Fragment key={`${sprint.title}-${sprintIdx}`}>
                  <div className="flex w-full flex-col gap-1.5">
                    <p className="w-full text-base font-semibold leading-6 tracking-normal text-foreground">
                      {sprint.title}
                    </p>
                    <MvpSprintTree sprint={sprint} />
                  </div>
                  {sprintIdx < sprints.length - 1 ? <Divider type="no-text" /> : null}
                </React.Fragment>
              ))}
            </div>
          </div>
        </AccordionPrimitive.Panel>
      </AccordionPrimitive.Item>
    </AccordionPrimitive.Root>
  );
}

/** Renders one sprint's phase groups as a collapsible tree (all phases open by default). */
function MvpSprintTree({ sprint }: { sprint: MvpSprint }) {
  // TextBlueprint is not remounted when a different blueprint is opened, so the
  // TreeProvider's mount-time expand state would otherwise go stale. Keying it
  // by the sprint's content forces a fresh, all-expanded tree per blueprint.
  const treeKey = React.useMemo(
    () =>
      `${sprint.title}::` +
      sprint.groups.map((g) => `${g.label ?? "~"}#${g.tasks.length}`).join("|"),
    [sprint]
  );

  // Every labelled phase starts expanded.
  const expandedIds = React.useMemo(
    () =>
      sprint.groups
        .map((g, i) => (g.label !== null ? `phase-${i}` : null))
        .filter((v): v is string => v !== null),
    [sprint]
  );

  return (
    <TreeProvider
      key={treeKey}
      defaultExpandedIds={expandedIds}
      selectable={false}
      showIcons={false}
      showLines
      indent={18}
    >
      <TreeView className="p-0">
        {sprint.groups.map((group, gi) => {
          const isLastGroup = gi === sprint.groups.length - 1;

          // Ungrouped (legacy / drift) — tasks render as flat top-level rows.
          if (group.label === null) {
            return (
              <React.Fragment key={`loose-${gi}`}>
                {group.tasks.map((task, ti) => (
                  <TreeNode
                    key={ti}
                    nodeId={`loose-${gi}-${ti}`}
                    level={0}
                    isLast={isLastGroup && ti === group.tasks.length - 1}
                  >
                    <TreeNodeTrigger hasChildren={false}>
                      <CheckCircle2
                        className="mr-1 size-4 shrink-0 text-muted-foreground"
                        strokeWidth={2}
                        aria-hidden
                      />
                      <TreeLabel className="leading-5 text-muted-foreground">
                        {task}
                      </TreeLabel>
                    </TreeNodeTrigger>
                  </TreeNode>
                ))}
              </React.Fragment>
            );
          }

          // Phase group — collapsible parent with its task children.
          return (
            <TreeNode
              key={`phase-${gi}`}
              nodeId={`phase-${gi}`}
              level={0}
              isLast={isLastGroup}
            >
              <TreeNodeTrigger hasChildren>
                <TreeExpander hasChildren />
                <TreeLabel className="font-medium leading-5 text-foreground">
                  {group.label}
                </TreeLabel>
              </TreeNodeTrigger>
              <TreeNodeContent hasChildren>
                {group.tasks.map((task, ti) => (
                  <TreeNode
                    key={ti}
                    nodeId={`phase-${gi}-task-${ti}`}
                    level={1}
                    isLast={ti === group.tasks.length - 1}
                  >
                    <TreeNodeTrigger hasChildren={false}>
                      <CheckCircle2
                        className="mr-1 size-4 shrink-0 text-muted-foreground"
                        strokeWidth={2}
                        aria-hidden
                      />
                      <TreeLabel className="leading-5 text-muted-foreground">
                        {task}
                      </TreeLabel>
                    </TreeNodeTrigger>
                  </TreeNode>
                ))}
              </TreeNodeContent>
            </TreeNode>
          );
        })}
      </TreeView>
    </TreeProvider>
  );
}
