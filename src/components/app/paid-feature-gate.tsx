import type { ReactNode } from "react";

/**
 * A control that belongs to a paid plan. Where the plan doesn't include it, it
 * is simply not drawn: the Billing page lists what each plan adds (see
 * lib/plan-features.ts). The real check is on the server.
 */
export function PaidFeature({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return enabled ? <>{children}</> : null;
}
