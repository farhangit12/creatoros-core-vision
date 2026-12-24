import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The browser's own checkbox in the app's colours. */
export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      className={cn("size-4 shrink-0 cursor-pointer accent-primary", className)}
      {...props}
    />
  );
}
