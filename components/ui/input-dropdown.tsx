import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { buttonInnerVariants, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ListMenu } from "@/components/ui/list-menu"

export interface InputDropdownOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
}

interface InputDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: InputDropdownOption[];
  className?: string;
  disabled?: boolean;
}

export function InputDropdown({
  value,
  onChange,
  options,
  className,
  disabled
}: InputDropdownProps) {
  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className={cn(
          buttonVariants({ hierarchy: "Secondary gray", size: "sm", icon: "False" }),
          // Hug the content: width = label + chevron + padding, single line.
          "h-auto min-h-9 w-auto whitespace-nowrap outline-none",
          "disabled:cursor-not-allowed",
          className
        )}
      >
        <span
          className={cn(
            buttonInnerVariants({ hierarchy: "Secondary gray", size: "sm", icon: "False" }),
            "h-auto min-h-0 w-full justify-center gap-1.5"
          )}
        >
          <span className="whitespace-nowrap text-sm font-medium leading-snug text-foreground">
            {selectedOption.label}
          </span>
          <ChevronDown className="size-4 shrink-0 text-foreground" />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        // w-max: popup grows to fit the longest label — never truncates
        className="bg-card border border-border p-1.5 rounded-[12px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)] w-max flex flex-col gap-0"
      >
        {options.map((opt) => (
          <ListMenu
            key={opt.value}
            onClick={() => onChange(opt.value)}
            variant="sm"
            leftIcon={opt.icon}
            label={opt.label}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
