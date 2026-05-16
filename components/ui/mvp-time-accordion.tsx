'use client';

// Figma Node: 1626-8662 — outer border stone-200 p-1 rounded-24 gap-1;
// head: white, border stone-200, shadow 10px, p-5 rounded-20, chevron in secondary icon button;
// body: border stone-200, p-5 rounded-20, gap-4 between sections; sprint block gap-3; tasks gap-2

import * as React from "react";
import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonInnerVariants, buttonVariants } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";

export type MvpSprint = {
  title: string;
  tasks: string[];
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
        "flex w-full flex-col items-start gap-1 overflow-hidden rounded-[24px] border border-stone-200 p-1",
        className
      )}
    >
      <AccordionPrimitive.Item value="time-to-mvp" className="flex w-full flex-col gap-1">
        <AccordionPrimitive.Header className="w-full">
          <AccordionPrimitive.Trigger
            className="group/trigger flex w-full cursor-pointer items-center gap-4 overflow-hidden rounded-[20px] border border-stone-200 bg-white p-5 text-left shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] outline-none"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-left tracking-normal">
              <p className="w-full text-sm font-medium leading-5 text-[#6a7282]">
                Estimated build time
              </p>
              <p className="w-full text-xl font-semibold leading-7 text-stone-800">{estimatedTime}</p>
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
                <ChevronDown className="size-4 text-stone-800 group-aria-expanded/trigger:hidden" />
                <ChevronUp className="hidden size-4 text-stone-800 group-aria-expanded/trigger:block" />
              </span>
            </span>
          </AccordionPrimitive.Trigger>
        </AccordionPrimitive.Header>

        <AccordionPrimitive.Panel className="w-full overflow-hidden data-open:animate-accordion-down data-closed:animate-accordion-up">
          <div className="h-(--accordion-panel-height) data-ending-style:h-0 data-starting-style:h-0">
            <div className="flex w-full flex-col gap-4 overflow-hidden rounded-[20px] border border-stone-200 p-5">
              {sprints.map((sprint, sprintIdx) => (
                <React.Fragment key={`${sprint.title}-${sprintIdx}`}>
                  <div className="flex w-full flex-col gap-2">
                    <p className="w-full text-base font-semibold leading-6 tracking-normal text-stone-800">
                      {sprint.title}
                    </p>
                    <div className="flex w-full flex-col gap-2">
                      {sprint.tasks.map((task, taskIdx) => (
                        <div key={`${sprint.title}-${taskIdx}`} className="flex w-full items-center gap-2">
                          <CheckCircle2 className="size-4 shrink-0 text-[#6a7282]" strokeWidth={2} />
                          <p className="text-sm font-regular leading-5 tracking-normal text-[#6a7282]">
                            {task}
                          </p>
                        </div>
                      ))}
                    </div>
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
