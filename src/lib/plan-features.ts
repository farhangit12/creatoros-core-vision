/**
 * Single source of truth for which studio capabilities are Paid-only
 * (Pro & Scale share the same unlock set -- Scale differs from Pro by its
 * limits, see PLANS in credits.ts). Imported by both the studio route files
 * (disable + upsell UI) and their server fns (real hard-block), so what a
 * user sees locked can never drift from what's actually enforced -- same
 * pattern as src/lib/credits.ts.
 */

import type { PlanId } from "@/lib/credits";
import { UserError } from "@/lib/errors";

export type FeatureKey =
  | "chat.attachments"
  | "script.multiOption"
  | "image.referenceImage"
  | "image.upscale"
  | "image.removeBackground"
  | "thumbnail.referenceImage"
  | "thumbnail.upscale"
  | "thumbnail.removeBackground";

const PAID_FEATURES: ReadonlySet<FeatureKey> = new Set<FeatureKey>([
  "chat.attachments",
  "script.multiOption",
  "image.referenceImage",
  "image.upscale",
  "image.removeBackground",
  "thumbnail.referenceImage",
  "thumbnail.upscale",
  "thumbnail.removeBackground",
]);

export function hasFeature(planId: PlanId, feature: FeatureKey): boolean {
  if (!PAID_FEATURES.has(feature)) return true;
  return planId === "pro" || planId === "scale";
}

export class FeatureNotAvailableError extends UserError {
  constructor(feature: FeatureKey) {
    super(`Your plan doesn't include this yet (${feature}).`);
    this.name = "FeatureNotAvailableError";
  }
}

export class BatchLimitExceededError extends UserError {
  constructor(
    public limit: number,
    public requested: number,
  ) {
    super(`Your plan allows up to ${limit} at a time (you asked for ${requested}).`);
    this.name = "BatchLimitExceededError";
  }
}
