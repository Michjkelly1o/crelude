import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Figma: Button component set — node 1610-3360
// Outer: 1.5px border, rounded 12 (sm/md) or 14 (lg/xl); inner fill rounded 10 + inset lighting via ::after

const buttonVariants = cva(
  "group/button box-border cursor-pointer inline-flex shrink-0 items-stretch justify-center overflow-hidden border border-transparent bg-transparent font-medium font-sans whitespace-nowrap transition-[border-color,box-shadow] outline-none select-none disabled:pointer-events-none",
  {
    variants: {
      hierarchy: {
        Primary: "",
        "Secondary gray": "",
        "Link color": "",
      },
      destructive: {
        true: "",
        false: "",
      },
      size: {
        sm: "",
        md: "",
        lg: "",
        xl: "",
      },
      icon: {
        False: "",
        Only: "",
      },
    },
    compoundVariants: [
      // Outer radius (filled variants only)
      {
        hierarchy: "Primary",
        size: ["sm", "md"],
        className: "rounded-[12px]",
      },
      {
        hierarchy: "Primary",
        size: ["lg", "xl"],
        className: "rounded-[14px]",
      },
      {
        hierarchy: "Secondary gray",
        size: ["sm", "md"],
        className: "rounded-[12px]",
      },
      {
        hierarchy: "Secondary gray",
        size: ["lg", "xl"],
        className: "rounded-[14px]",
      },

      // Primary — outer border
      {
        hierarchy: "Primary",
        destructive: false,
        className:
          "border-[1.5px] border-stone-800 hover:border-stone-700 focus-visible:border-2 focus-visible:border-stone-300 disabled:border disabled:border-stone-100 disabled:hover:border-stone-100",
      },
      {
        hierarchy: "Primary",
        destructive: true,
        className:
          "border-[1.5px] border-red-700 hover:border-red-800 focus-visible:border-2 focus-visible:border-red-300 disabled:border disabled:border-red-100 disabled:hover:border-red-100",
      },

      // Secondary — outer border
      {
        hierarchy: "Secondary gray",
        destructive: false,
        className:
          "border-[1.5px] border-stone-200 hover:border-stone-200 focus-visible:border-2 focus-visible:border-stone-300 disabled:border disabled:border-stone-100 disabled:hover:border-stone-100",
      },
      {
        hierarchy: "Secondary gray",
        destructive: true,
        className:
          "border-[1.5px] border-stone-200 hover:border-stone-200 focus-visible:border-2 focus-visible:border-red-200 disabled:border disabled:border-stone-100 disabled:hover:border-stone-100",
      },

      // Link
      {
        hierarchy: "Link color",
        className:
          "rounded-none border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:ring-stone-300 focus-visible:ring-offset-0",
      },
      {
        hierarchy: "Link color",
        destructive: true,
        className: "focus-visible:ring-red-200",
      },

      // Heights — text
      { size: "sm", icon: "False", hierarchy: "Primary", className: "min-h-9" },
      { size: "sm", icon: "False", hierarchy: "Secondary gray", className: "min-h-9" },
      { size: "md", icon: "False", hierarchy: "Primary", className: "min-h-10" },
      { size: "md", icon: "False", hierarchy: "Secondary gray", className: "min-h-10" },
      { size: "lg", icon: "False", hierarchy: "Primary", className: "min-h-11" },
      { size: "lg", icon: "False", hierarchy: "Secondary gray", className: "min-h-11" },
      { size: "xl", icon: "False", hierarchy: "Primary", className: "min-h-12" },
      { size: "xl", icon: "False", hierarchy: "Secondary gray", className: "min-h-12" },

      // Icon-only footprint
      { size: "sm", icon: "Only", hierarchy: "Primary", className: "size-10" },
      { size: "sm", icon: "Only", hierarchy: "Secondary gray", className: "size-10" },
      { size: "md", icon: "Only", hierarchy: "Primary", className: "size-11" },
      { size: "md", icon: "Only", hierarchy: "Secondary gray", className: "size-11" },
      { size: "lg", icon: "Only", hierarchy: "Primary", className: "size-12" },
      { size: "lg", icon: "Only", hierarchy: "Secondary gray", className: "size-12" },
      { size: "xl", icon: "Only", hierarchy: "Primary", className: "size-[52px]" },
      { size: "xl", icon: "Only", hierarchy: "Secondary gray", className: "size-[52px]" },

      // Link: no fixed height
      { hierarchy: "Link color", size: "sm", icon: "False", className: "h-auto min-h-0" },
      { hierarchy: "Link color", size: "md", icon: "False", className: "h-auto min-h-0" },
      { hierarchy: "Link color", size: "lg", icon: "False", className: "h-auto min-h-0" },
      { hierarchy: "Link color", size: "xl", icon: "False", className: "h-auto min-h-0" },
    ],
    defaultVariants: {
      hierarchy: "Primary",
      destructive: false,
      size: "md",
      icon: "False",
    },
  }
)

const buttonInnerVariants = cva(
  "relative z-0 box-border inline-flex h-full w-full min-h-0 items-center justify-center overflow-hidden rounded-[10px] border-0 transition-[background-color,color,box-shadow] [&_svg]:pointer-events-none [&_svg]:shrink-0 after:absolute after:inset-0 after:z-[1] after:rounded-[10px] after:pointer-events-none after:content-['']",
  {
    variants: {
      hierarchy: {
        Primary: "",
        "Secondary gray": "",
        "Link color": "",
      },
      destructive: {
        true: "",
        false: "",
      },
      size: {
        sm: "",
        md: "",
        lg: "",
        xl: "",
      },
      icon: {
        False: "",
        Only: "",
      },
    },
    compoundVariants: [
      // Primary — fill + inset (Figma default / hover / focus / disabled)
      {
        hierarchy: "Primary",
        destructive: false,
        className:
          "bg-stone-800 text-white group-hover/button:bg-stone-900 group-disabled/button:bg-stone-25 group-disabled/button:text-stone-400 after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.7),inset_0px_4px_5px_0px_rgba(255,255,255,0.25)] group-hover/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.7)] group-focus-visible/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.7),inset_0px_4px_8px_0px_rgba(255,255,255,0.4)] group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05)]",
      },
      {
        hierarchy: "Primary",
        destructive: true,
        className:
          "bg-red-700 text-white group-hover/button:bg-red-800 group-disabled/button:bg-red-50 group-disabled/button:text-red-300 after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.2),inset_0px_4px_5px_0px_rgba(255,255,255,0.25)] group-hover/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.25)] group-focus-visible/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.2),inset_0px_4px_8px_0px_rgba(255,255,255,0.35)] group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05)]",
      },

      // Secondary
      {
        hierarchy: "Secondary gray",
        destructive: false,
        className:
          "bg-white text-stone-800 group-hover/button:bg-stone-25 group-hover/button:text-stone-900 group-disabled/button:bg-stone-25 group-disabled/button:text-stone-400 after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.1),inset_0px_4px_8px_0px_rgba(255,255,255,0.9)] group-hover/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.1)] group-focus-visible/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.1),inset_0px_4px_8px_0px_rgba(255,255,255,0.95)] group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05)]",
      },
      {
        hierarchy: "Secondary gray",
        destructive: true,
        className:
          "bg-white text-red-700 group-hover/button:bg-stone-25 group-disabled/button:bg-red-50 group-disabled/button:text-red-300 after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.1),inset_0px_6px_12px_0px_rgba(255,255,255,0.9)] group-hover/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.1)] group-focus-visible/button:after:shadow-[inset_0px_-2px_3px_0px_rgba(0,0,0,0.1),inset_0px_6px_12px_0px_rgba(255,255,255,0.95)] group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05)]",
      },

      // Link — no pseudo overlay
      {
        hierarchy: "Link color",
        destructive: false,
        className:
          "h-auto w-auto rounded-none bg-transparent p-0 shadow-none text-stone-800 after:hidden group-hover/button:text-stone-900 group-disabled/button:text-stone-400",
      },
      {
        hierarchy: "Link color",
        destructive: true,
        className:
          "h-auto w-auto rounded-none bg-transparent p-0 shadow-none text-red-700 after:hidden group-hover/button:text-red-800 group-disabled/button:text-red-300",
      },

      // Text + icon padding / type (Figma)
      { size: "sm", icon: "False", className: "gap-1.5 px-[14px] py-2 text-sm leading-5" },
      { size: "md", icon: "False", className: "gap-1.5 px-4 py-2.5 text-sm leading-5" },
      { size: "lg", icon: "False", className: "gap-1.5 px-[18px] py-2.5 text-base leading-6" },
      { size: "xl", icon: "False", className: "gap-1.5 px-5 py-3 text-base leading-6" },

      { size: "sm", icon: "Only", className: "p-2 [&_svg:not([class*='size-'])]:size-4" },
      { size: "md", icon: "Only", className: "p-2.5 [&_svg:not([class*='size-'])]:size-4" },
      { size: "lg", icon: "Only", className: "p-3 [&_svg:not([class*='size-'])]:size-[18px]" },
      { size: "xl", icon: "Only", className: "p-3.5 [&_svg:not([class*='size-'])]:size-5" },

      { hierarchy: "Link color", size: "sm", icon: "False", className: "gap-1.5 px-0 py-0 text-sm leading-5" },
      { hierarchy: "Link color", size: "md", icon: "False", className: "gap-1.5 px-0 py-0 text-sm leading-5" },
      { hierarchy: "Link color", size: "lg", icon: "False", className: "gap-1.5 px-0 py-0 text-base leading-6" },
      { hierarchy: "Link color", size: "xl", icon: "False", className: "gap-1.5 px-0 py-0 text-base leading-6" },
    ],
    defaultVariants: {
      hierarchy: "Primary",
      destructive: false,
      size: "md",
      icon: "False",
    },
  }
)

const buttonContentVariants = cva(
  "relative z-10 box-border inline-flex h-full w-full items-center",
  {
    variants: {
      icon: {
        /** Icon + label share this row — gap matches Figma sm/md/lg/xl inner padding scale. */
        False: "min-w-0 justify-center gap-1.5 text-center",
        Only: "justify-center",
      },
    },
    defaultVariants: {
      icon: "False",
    },
  }
)

function Button({
  className,
  hierarchy = "Primary",
  destructive = false,
  size = "md",
  icon = "False",
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ hierarchy, destructive, size, icon }), className)}
      {...props}
    >
      <span className={buttonInnerVariants({ hierarchy, destructive, size, icon })}>
        <span className={buttonContentVariants({ icon })}>{children}</span>
      </span>
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
export { buttonInnerVariants, buttonContentVariants }
