"use client"

import * as React from "react"
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area"
import { cn } from "@/lib/utils"

// We create an interface that allows 'visibility' but doesn't pass it to the Root
interface ScrollAreaProps extends React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root> {
  visibility?: "always" | "hover" | "hidden"
}

function ScrollArea({
  className,
  children,
  visibility = "hover", // Default to hover behavior
  ...props
}: ScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      // Added 'group/scroll-area' so the scrollbar can see when the container is hovered
      className={cn("relative group/scroll-area", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className="size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      
      {/* We pass the visibility state to our custom ScrollBar component */}
      <ScrollBar visibility={visibility} />
      
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

interface ScrollBarProps extends React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Scrollbar> {
  visibility?: "always" | "hover" | "hidden"
}

function ScrollBar({
  className,
  orientation = "vertical",
  visibility = "hover",
  ...props
}: ScrollBarProps) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "flex touch-none p-px transition-opacity duration-300 select-none",
        // CSS HOVER LOGIC:
        // 1. If visibility is 'hover', set opacity to 0 by default.
        // 2. When the parent 'group/scroll-area' is hovered, set opacity to 100.
        visibility === "hover" && "opacity-0 group-hover/scroll-area:opacity-100",
        visibility === "hidden" && "hidden",
        "data-horizontal:h-2.5 data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent",
        "data-vertical:h-full data-vertical:w-2.5 data-vertical:border-l data-vertical:border-l-transparent",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="relative flex-1 rounded-full bg-border"
      />
    </ScrollAreaPrimitive.Scrollbar>
  )
}

export { ScrollArea, ScrollBar }