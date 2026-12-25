import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const link = "text-accent-brand hover:underline";

/**
 * What someone is told before an account is made. Google can make one from the sign-in page too, so both
 * pages show it. 18 in India: the DPDP Act asks a parent's verified consent below that, which we can't take.
 */
export function JoinNotice({ start, className }: { start: ReactNode; className?: string }) {
  return (
    <p className={cn("text-[13px] leading-relaxed text-text-muted", className)}>
      {start} you agree to the{" "}
      <a href="/terms" target="_blank" rel="noopener noreferrer" className={link}>
        Terms of Service
      </a>
      , have read the{" "}
      <a href="/privacy" target="_blank" rel="noopener noreferrer" className={link}>
        Privacy Policy
      </a>
      , and are at least 16 (18 in India).
    </p>
  );
}
