import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Wraps a studio control that's Paid-only (see src/lib/plan-features.ts for
 * what gates each control). When `enabled` is false, renders the control
 * inert with a small "Pro" badge and an upgrade tooltip -- same lock UI
 * regardless of which studio/control it wraps. Purely a UI affordance; the
 * real enforcement lives server-side in each studio's server fn.
 */
export function PaidFeatureLock({
  enabled,
  label,
  children,
  className,
}: {
  enabled: boolean;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  if (enabled) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={cn("inline-flex items-center gap-2", className)}>
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint px-2 py-0.5 text-[12px] font-medium text-accent-brand">
            <Lock className="size-3" aria-hidden="true" />
            Pro
          </span>
          <div aria-disabled className="pointer-events-none flex-1 opacity-50">
            {children}
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent>Upgrade to Pro to unlock {label}</TooltipContent>
    </Tooltip>
  );
}
