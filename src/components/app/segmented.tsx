import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A small row of choices where exactly one is on, such as Grid / List. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  iconOnly,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
  iconOnly?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex shrink-0 gap-1 rounded-2xl bg-surface-2 p-1", className)}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={iconOnly ? text : undefined}
          title={iconOnly ? text : undefined}
          onClick={() => onChange(v)}
          className="flex h-8 min-w-9 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 text-[13px] text-text-muted transition-colors duration-150 hover:text-foreground aria-pressed:bg-accent-tint aria-pressed:text-foreground pointer-coarse:h-10 pointer-coarse:min-w-11"
        >
          {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
          {iconOnly ? null : text}
        </button>
      ))}
    </div>
  );
}
