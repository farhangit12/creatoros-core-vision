import { imageCostMicros } from "./image-size";
import type { TokenUsage } from "./types";

/**
 * What a generation would cost at list prices, in millionths of a dollar. The app runs on free plans, so nobody
 * is charged this; the AI usage page shows it as "Est. cost".
 *
 * - Groq: gpt-oss-120b, $0.15 in and $0.60 out per million tokens (third-party price lists, checked 2026-12-26).
 *   Backup models use the same figures.
 * - OpenRouter: free models only, so nothing.
 * - Cloudflare: its published price per picture tile, see image-size.ts.
 */

const GROQ_INPUT_MICROS_PER_MILLION = 150_000;
const GROQ_OUTPUT_MICROS_PER_MILLION = 600_000;

/** `null` when there is nothing to price. `provider` is the one that really answered (router.ts may switch). */
export function estimateTextCostMicros(
  provider: string,
  usage: TokenUsage | null | undefined,
): number | null {
  if (provider === "openrouter") return 0;
  if (provider !== "groq" || !usage) return null;
  return Math.round(
    (usage.promptTokens * GROQ_INPUT_MICROS_PER_MILLION +
      usage.completionTokens * GROQ_OUTPUT_MICROS_PER_MILLION) /
      1_000_000,
  );
}

/** Sums per-asset image costs for a batch (Image/Thumbnail Studio can
 * generate multiple variations in one call). */
export function calculateCloudflareBatchCostMicros(
  assets: Array<{ width: number; height: number }>,
  hasReferenceImage: boolean,
): number {
  return assets.reduce(
    (total, asset) => total + imageCostMicros(asset.width, asset.height, hasReferenceImage),
    0,
  );
}

/** Formats micro-dollars as a real, human-readable dollar amount. Never
 * rounds a genuinely non-zero cost down to "$0.00" -- shows "<$0.0001" for
 * anything smaller than that instead, so the number stays honest. */
export function formatCostMicros(costMicros: number | null | undefined): string {
  if (costMicros === null || costMicros === undefined) return "—";
  if (costMicros === 0) return "$0.00";
  const dollars = costMicros / 1_000_000;
  if (dollars < 0.0001) return "<$0.0001";
  return `$${dollars.toFixed(4)}`;
}
