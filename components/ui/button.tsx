import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Figma: Button component set — node 1610-3360
// Outer: 1.5px border, rounded 12 (sm/md) or 14 (lg/xl); inner fill rounded 10 + inset lighting via ::after

const buttonVariants = cva(
  "group/button box-border cursor-pointer inline-flex shrink-0 items-center justify-center overflow-hidden border border-transparent bg-transparent font-medium font-sans whitespace-nowrap transition-[border-color,box-shadow] outline-none select-none disabled:pointer-events-none",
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
          "border-[1px] border-primary hover:border-primary-outline-hover focus-visible:border-2 focus-visible:border-ring disabled:border disabled:border-border-subtle disabled:hover:border-border-subtle",
      },
      {
        hierarchy: "Primary",
        destructive: true,
        className:
          "border-[1px] border-btn-destructive-border hover:border-btn-destructive-border-hover focus-visible:border-2 focus-visible:border-btn-destructive-border-focus disabled:border disabled:border-btn-destructive-border-disabled disabled:hover:border-btn-destructive-border-disabled",
      },

      // Secondary — outer border
      {
        hierarchy: "Secondary gray",
        destructive: false,
        className:
          "border-[1px] border-border hover:border-border focus-visible:border-2 focus-visible:border-ring disabled:border disabled:border-border-subtle disabled:hover:border-border-subtle",
      },
      {
        hierarchy: "Secondary gray",
        destructive: true,
        className:
          "border-[1px] border-border hover:border-border focus-visible:border-2 focus-visible:border-btn-destructive-ring-focus disabled:border disabled:border-border-subtle disabled:hover:border-border-subtle",
      },

      // Link
      {
        hierarchy: "Link color",
        className:
          "rounded-none border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
      },
      {
        hierarchy: "Link color",
        destructive: true,
        className: "focus-visible:ring-btn-destructive-ring-focus",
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
  "relative z-0 box-border inline-flex h-full w-full min-h-0 items-center justify-center overflow-hidden rounded-[10px] border-0 transition-[background-color,color,box-shadow] [&_svg]:pointer-events-none after:absolute after:inset-0 after:z-[1] after:rounded-[10px] after:pointer-events-none after:content-['']",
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
          "bg-primary text-primary-foreground group-hover/button:bg-primary-hover group-disabled/button:bg-background group-disabled/button:text-muted-foreground after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.05),inset_0px_-2px_4px_0px_rgba(255,255,255,0.15)] group-hover/button:after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.1)] group-focus-visible/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05),inset_0px_-2px_4px_0px_rgba(255,255,255,0.25)] group-disabled/button:after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.05)] " +
          // Dark mode primary (near-white bg): mirror Secondary's softness recipe — wide 8px blur,
          // low opacity bottom dark for a diffuse depth shadow. No white top rim (invisible on a
          // near-white bg anyway, and it was what made the edge feel hard).
          "dark:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.08)] dark:group-hover/button:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.10)] dark:group-focus-visible/button:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.10)] dark:group-disabled/button:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.04)]",
      },
      {
        hierarchy: "Primary",
        destructive: true,
        className:
          // Same shadows light + dark — `--btn-destructive-bg` stays red-700 in both modes,
          // so the existing rim recipe transfers directly.
          "bg-btn-destructive-bg text-destructive-foreground group-hover/button:bg-btn-destructive-bg-hover group-disabled/button:bg-btn-destructive-bg-disabled group-disabled/button:text-btn-destructive-text-disabled after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.05),inset_0px_-2px_4px_0px_rgba(255,255,255,0.15)] group-hover/button:after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.06)] group-focus-visible/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05),inset_0px_-2px_4px_0px_rgba(255,255,255,0.25)] group-disabled/button:after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.05)]" +
          "dark:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.08)] dark:group-hover/button:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.10)] dark:group-focus-visible/button:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.10)] dark:group-disabled/button:after:shadow-[inset_0px_-2px_8px_0px_rgba(0,0,0,0.04)]",
      },

      // Secondary
      {
        hierarchy: "Secondary gray",
        destructive: false,
        className:
          "bg-card text-foreground group-hover/button:bg-background group-hover/button:text-foreground group-disabled/button:bg-background group-disabled/button:text-muted-foreground after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.05),inset_0px_4px_8px_0px_rgba(255,255,255,0.9)] group-hover/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.08)] group-focus-visible/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05),inset_0px_4px_8px_0px_rgba(255,255,255,0.95)] group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05)] " +
          // dark mode: bg flips to stone-900 — the 90% white top glow becomes a halo, so swap to a
          // small top white rim + deeper bottom inset for depth.
          "dark:after:shadow-[inset_0px_-1px_6px_0px_rgba(0,0,0,0.5),inset_0px_1px_2px_0px_rgba(255,255,255,0.08)] dark:group-hover/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.25)] dark:group-focus-visible/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.25),inset_0px_1px_2px_0px_rgba(255,255,255,0.10)] dark:group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.10)]",
      },
      {
        hierarchy: "Secondary gray",
        destructive: true,
        className:
          "bg-card text-btn-secondary-destructive-text group-hover/button:bg-background group-disabled/button:bg-btn-destructive-bg-disabled group-disabled/button:text-btn-destructive-text-disabled after:shadow-[inset_0px_-1px_2px_0px_rgba(0,0,0,0.05),inset_0px_6px_12px_0px_rgba(255,255,255,0.9)] group-hover/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.08)] group-focus-visible/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05),inset_0px_6px_12px_0px_rgba(255,255,255,0.95)] group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.05)] " +
          // dark mode: same surface as non-destructive secondary, same rim recipe.
          "dark:after:shadow-[inset_0px_-1px_6px_0px_rgba(0,0,0,0.5),inset_0px_1px_2px_0px_rgba(255,255,255,0.08)] dark:group-hover/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.25)] dark:group-focus-visible/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.25),inset_0px_1px_2px_0px_rgba(255,255,255,0.10)] dark:group-disabled/button:after:shadow-[inset_0px_-2px_2px_0px_rgba(0,0,0,0.10)]",
      },

      // Link — no pseudo overlay
      {
        hierarchy: "Link color",
        destructive: false,
        className:
          "h-auto w-auto rounded-none bg-transparent p-0 shadow-none text-foreground after:hidden group-hover/button:text-foreground group-disabled/button:text-muted-foreground",
      },
      {
        hierarchy: "Link color",
        destructive: true,
        className:
          "h-auto w-auto rounded-none bg-transparent p-0 shadow-none text-btn-secondary-destructive-text after:hidden group-hover/button:text-btn-destructive-bg-hover group-disabled/button:text-btn-destructive-text-disabled",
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
