// Image sizes and what they use of the free allowance. No server code: the screens show the same prices.

/** Cloudflare's price per 512 px tile, in millionths of a dollar (developers.cloudflare.com/workers-ai). */
const TILE_PX = 512;
const INPUT_TILE_MICROS = 59;
const OUTPUT_TILE_MICROS = 287;
// 1,000 of Cloudflare's daily 10,000 free units ("neurons") cost $0.011; one credit is 21 of them.
const MICROS_PER_CREDIT = 21 * 11;

/** A draft is one tile: about a quarter of the allowance of a full-size picture. */
export type ImageQuality = "draft" | "full";
export type ImageJob = {
  kind: "image" | "thumbnail";
  aspectRatio: string;
  hasReference: boolean;
  quality?: ImageQuality | undefined;
};

/** 1024x1024 and 1280x720 are the two sizes checked live with the model, so nothing goes past them. */
export function imageDimensions({ kind, aspectRatio, quality }: Omit<ImageJob, "hasReference">): {
  width: number;
  height: number;
} {
  const match = /^(\d+):(\d+)$/.exec(aspectRatio.trim());
  const w = Number(match?.[1]) || 1;
  const h = Number(match?.[2]) || 1;
  const wide = Math.max(w, h) / Math.min(w, h) >= 16 / 9;
  const longest = quality === "draft" ? 512 : kind === "thumbnail" && wide ? 1280 : 1024;
  const side = (n: number) => Math.max(8, Math.round((longest * n) / Math.max(w, h) / 8) * 8);
  return { width: side(w), height: side(h) };
}

/** Published price of one picture. The reference picture is assumed to be about as large as the result. */
export function imageCostMicros(width: number, height: number, hasReference: boolean): number {
  const tiles = Math.ceil(width / TILE_PX) * Math.ceil(height / TILE_PX);
  return tiles * (OUTPUT_TILE_MICROS + (hasReference ? INPUT_TILE_MICROS : 0));
}

export function imageCredits(job: ImageJob): number {
  const { width, height } = imageDimensions(job);
  return Math.ceil(imageCostMicros(width, height, job.hasReference) / MICROS_PER_CREDIT);
}
