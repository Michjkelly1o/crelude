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
          "h-auto min-h-9 w-full whitespace-normal outline-none",
          "disabled:cursor-not-allowed",
          className
        )}
      >
        <span
          className={cn(
            buttonInnerVariants({ hierarchy: "Secondary gray", size: "sm", icon: "False" }),
            "h-auto min-h-0 w-full justify-between gap-2 sm:gap-6"
          )}
        >
          <span className="min-w-0 flex-1 whitespace-normal break-words text-left text-sm font-medium leading-snug text-stone-800">
            {selectedOption.label}
          </span>
          <ChevronDown className="size-4 shrink-0 text-stone-800" />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="bg-white border border-stone-200 p-1 rounded-[12px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)] min-w-[170px] flex flex-col gap-0"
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
