import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The browser's own slider: arrow keys, touch and screen readers work without a library. */
export function Slider({
  value,
  onValueChange,
  className,
  ...props
}: Omit<ComponentProps<"input">, "value" | "type" | "onChange"> & {
  value: number[];
  onValueChange: (value: number[]) => void;
}) {
  return (
    <input
      type="range"
      value={value[0]}
      onChange={(event) => onValueChange([Number(event.target.value)])}
      className={cn("h-6 w-full cursor-pointer accent-primary", className)}
      {...props}
    />
  );
}
