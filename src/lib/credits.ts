/**
 * The one place for plan limits and credit prices. The screens show these numbers and the server charges
 * by them, so they can't drift apart.
 *
 * 1 credit = 1,000 AI tokens (what goes in plus what comes out), rounded up. Images are priced by the share
 * of the daily free image allowance they use, so a credit is worth about the same everywhere.
 */
import { imageCredits, type ImageJob } from "@/lib/ai/image-size";

export const PLAN_IDS = ["free", "pro", "scale"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanDefinition {
  id: PlanId;
  name: string;
  monthlyPriceUsd: number;
  /** null: unlimited. Only the daily share (fair use) applies, and the credit balance is left alone. */
  monthlyCredits: number | null;
  /** Fair share per person per UTC day, because every user shares one free AI allowance. */
  dailyCredits: number;
  imagesAtOnce: number;
  thumbnailsAtOnce: number;
  storageBytes: number;
  /** This plan pauses once this share of the app's daily free AI allowance is used. */
  sharedPoolStop: number;
}

/** Paid plans can't be bought while payments are in test mode: a free test card would unlock Pro or
 * Scale and use up the AI quota everyone shares. Also removes the checkout endpoint (auth.ts). */
export const CHECKOUT_ENABLED: boolean = false;

const MB = 1024 ** 2;

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    monthlyPriceUsd: 0,
    monthlyCredits: 200,
    dailyCredits: 25,
    imagesAtOnce: 2,
    thumbnailsAtOnce: 1,
    storageBytes: 100 * MB,
    sharedPoolStop: 0.7,
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyPriceUsd: 19,
    monthlyCredits: 2000,
    dailyCredits: 200,
    imagesAtOnce: 4,
    thumbnailsAtOnce: 2,
    storageBytes: 1024 * MB,
    sharedPoolStop: 0.9,
  },
  scale: {
    id: "scale",
    name: "Scale",
    monthlyPriceUsd: 49,
    monthlyCredits: null,
    dailyCredits: 1000,
    imagesAtOnce: 8,
    thumbnailsAtOnce: 4,
    storageBytes: 5 * 1024 * MB,
    sharedPoolStop: 0.95,
  },
};

/** A pack of extra credits for paid plans. Used after the plan's own credits, and it doesn't expire.
 * Can't be bought while CHECKOUT_ENABLED is false. */
export const EXTRA_CREDITS = { credits: 1000, priceUsd: 5 };

export function planOf(planId: string | null | undefined): PlanDefinition {
  return PLANS[planId as PlanId] ?? PLANS.free;
}

/** What an action usually costs, and the most it can ever cost. The most is held while the AI works and
 * the unused part goes back. */
export type CreditEstimate = { typical: number; max: number };

const TOKENS_PER_CREDIT = 1000;

export function creditsForTokens(tokens: number): number {
  return Math.max(1, Math.ceil(tokens / TOKENS_PER_CREDIT));
}

/** `max` follows from the token limits in ai/providers/text/openai-compatible.ts. */
export const CREDIT_ESTIMATES = {
  chat: { typical: 2, max: 10 },
  agentStep: { typical: 1, max: 5 },
  imagePrompt: { typical: 1, max: 2 },
} satisfies Record<string, CreditEstimate>;

export type ScriptQuality = "fast" | "best";

export function scriptGenerateCost(multiOption: boolean, quality: ScriptQuality): CreditEstimate {
  if (quality === "best") return { typical: multiOption ? 5 : 3, max: 7 };
  return { typical: multiOption ? 4 : 2, max: 5 };
}

/** One script section is one AI call. */
export function scriptRewriteCost(sections = 1): CreditEstimate {
  return { typical: sections, max: 3 * sections };
}

/** Images have a fixed price: their size is known before they are made. */
export function imageCost(job: ImageJob & { count: number }): CreditEstimate {
  const credits = imageCredits(job) * job.count;
  return { typical: credits, max: credits };
}

const CHARS_PER_INDEX_CREDIT = 13_000;

/** Adding a file to the knowledge base: 1 to 8 credits by length. */
export function indexCost(chars: number): CreditEstimate {
  const credits = Math.max(1, Math.ceil(chars / CHARS_PER_INDEX_CREDIT));
  return { typical: credits, max: credits };
}

export function formatEstimate({ typical, max }: CreditEstimate): string {
  if (typical === max) return `${typical} ${typical === 1 ? "credit" : "credits"}`;
  return `About ${typical} ${typical === 1 ? "credit" : "credits"}, at most ${max}`;
}
