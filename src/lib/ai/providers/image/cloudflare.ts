import {
  ProviderHttpError,
  type ImageProvider,
  type ImageProviderAsset,
  type ImageProviderRequest,
  type ImageProviderResult,
} from "../types";
import { imageDimensions } from "../../image-size";
import { DAILY_AI_LIMIT_MESSAGE, UserError } from "@/lib/errors";
import { isDailyLimitMessage } from "@/lib/server/free-limits";
import { markAsAi } from "@/lib/ai-mark";
import { isUnsafePicture, UNSAFE_PICTURE_MESSAGE } from "../../guardrails";
import { busyPause, waitInLine } from "../../busy";
import { isOwnCloudinaryUrl, uploadImageToCloudinary } from "@/lib/server/files-storage";

/**
 * Only this file may read CLOUDFLARE_* env vars or call the Cloudflare
 * Workers AI API, per the server-only boundary documented in providers/types.ts.
 *
 * Model: @cf/black-forest-labs/flux-2-klein-4b. Chosen over
 * stable-diffusion-xl-base-1.0 and flux-1-schnell (Phase 3H-B eval) because
 * it's the only free-plan-compatible model that was live-verified to support
 * ALL THREE image operations in one model: text-to-image, arbitrary
 * width/height (aspect ratio), and real image-to-image editing via a
 * multipart `image` field -- SDXL's documented img2img params are accepted
 * by validation but rejected at execution ("input tensor `image` is not
 * present in the model"), and the dedicated stable-diffusion-v1-5-img2img
 * model was persistently capacity-exhausted (429) during evaluation.
 * flux-2-klein-9b was ruled out: ~14x the Neuron cost per image (would burn
 * the entire 10k/day free allocation in ~7 images).
 *
 * Unlike the other Workers AI image models, this one requires
 * multipart/form-data (JSON is rejected: "required properties at '/' are
 * 'multipart'"), confirmed live.
 */
const CLOUDFLARE_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const CLOUDINARY_FOLDER = "creatoros-ai-assets";
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;

function getAccountId(): string {
  const accountId = process.env["CLOUDFLARE_ACCOUNT_ID"];
  if (!accountId) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID is not configured on the server.");
  }
  return accountId;
}

function getApiToken(): string {
  const apiToken = process.env["CLOUDFLARE_API_TOKEN"];
  if (!apiToken) {
    throw new Error("CLOUDFLARE_API_TOKEN is not configured on the server.");
  }
  return apiToken;
}

function buildPrompt(request: ImageProviderRequest): string {
  const parts = [request.prompt.trim(), request.style?.trim()].filter((part): part is string =>
    Boolean(part),
  );
  const base =
    parts.length > 0 ? parts.join(", ") : "A high quality image for a content creator's video.";

  // No verified strength/guidance parameter exists for this model (only
  // prompt/width/height/image are confirmed-working, per this file's own
  // top-of-file eval notes) -- rather than guess at an unconfirmed field
  // that could be silently ignored or rejected outright, reference fidelity
  // is pushed through the one channel already proven to work: the prompt
  // text itself, explicitly instructing the model to preserve the source.
  if (request.sourceAssetUrl) {
    return `Closely preserve the subject, composition, colors and style of the provided reference image. ${base}`;
  }
  return base;
}

// Renders exact user text as a real Cloudinary text overlay instead of
// leaving it to the diffusion model, which -- like every current image
// model -- renders in-image text unreliably (misspellings, garbled
// characters). This is deterministic and correct by construction, not an
// AI guess.
function applyTextOverlay(url: string, text: string): string {
  // encodeURIComponent already escapes the characters Cloudinary's URL
  // transformation syntax treats specially (",", "/", "%"), so no further
  // manual escaping is needed.
  const encoded = encodeURIComponent(text);
  const transformation = `l_text:Arial_64_bold:${encoded},co_white,g_south,y_48,w_0.86,c_fit,fl_relative,b_rgb:00000099`;
  return url.replace("/upload/", `/upload/${transformation}/`);
}

const TEXT_OVERLAY = /\/upload\/(l_text:[^/]+)\//;

const SOURCE_IMAGE_TIMEOUT_MS = 15_000;
// Under image-service.ts's 90s limit, so the request is really cancelled, not just abandoned.
const GENERATE_TIMEOUT_MS = 80_000;

interface SourceImage {
  bytes: Buffer;
  mimeType: string;
}

async function fetchSourceImage(sourceAssetUrl: string): Promise<SourceImage> {
  // The URL can come from the browser: only fetch images on our own Cloudinary account (SSRF guard).
  if (!isOwnCloudinaryUrl(sourceAssetUrl)) {
    throw new UserError("Upload the reference image again and retry.");
  }
  const response = await fetch(sourceAssetUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_IMAGE_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch source image for variation (status ${response.status}).`);
  }
  if (Number(response.headers.get("content-length")) > MAX_SOURCE_BYTES)
    throw new UserError("That reference image is too large.");
  const mimeType = response.headers.get("content-type") ?? "image/jpeg";
  const bytes = Buffer.from(await response.arrayBuffer());
  return { bytes, mimeType };
}

async function runFluxKlein(params: {
  prompt: string;
  width: number;
  height: number;
  sourceImage: SourceImage | undefined;
}): Promise<Buffer> {
  const form = new FormData();
  form.append("prompt", params.prompt);
  form.append("width", String(params.width));
  form.append("height", String(params.height));
  if (params.sourceImage) {
    form.append(
      "image",
      new Blob([Uint8Array.from(params.sourceImage.bytes)], { type: params.sourceImage.mimeType }),
      "source",
    );
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${getAccountId()}/ai/run/${CLOUDFLARE_MODEL}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${getApiToken()}` },
    body: form,
    signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
  });

  const json = (await response.json()) as {
    success?: boolean;
    result?: { image?: string };
    errors?: Array<{ message?: string; code?: number }>;
  };

  if (!response.ok || json.success === false) {
    // A 401 here is Cloudflare rejecting our own server credentials, never
    // something the requesting user did -- surface that distinction instead
    // of passing through Cloudflare's generic "Authentication error" string,
    // which reads like a user-auth problem and sends people down the wrong
    // debugging path (this exact confusion cost real time -- see CLAUDE.md's
    // Cloudflare Workers AI token note).
    const message =
      response.status === 401
        ? "Image generation is temporarily unavailable (a provider credentials issue on our side, not something you did). Try again shortly, or let support know if it persists."
        : (json.errors?.[0]?.message ??
          `Cloudflare Workers AI request failed with status ${response.status}.`);
    if (isDailyLimitMessage(message)) throw new UserError(DAILY_AI_LIMIT_MESSAGE);
    throw new ProviderHttpError(message, response.status, response.headers);
  }
  if (!json.result?.image) {
    throw new Error("Cloudflare Workers AI returned no image data.");
  }
  return Buffer.from(json.result.image, "base64");
}

/** Waits and tries again when the image service is busy. */
async function runWhenFree(
  params: Parameters<typeof runFluxKlein>[0],
  onBusy: (() => void) | undefined,
): Promise<Buffer> {
  const startedAt = Date.now();
  for (let round = 1; ; round++) {
    try {
      return await runFluxKlein(params);
    } catch (error) {
      const pause = busyPause([error], round, startedAt);
      if (pause === null) throw error;
      onBusy?.();
      await waitInLine(pause);
    }
  }
}

async function generateOne(
  request: ImageProviderRequest,
  prompt: string,
  dimensions: { width: number; height: number },
  variantIndex: number,
  sourceImage: SourceImage | undefined,
): Promise<ImageProviderAsset> {
  const imageBytes = await runWhenFree({ prompt, ...dimensions, sourceImage }, request.onBusy);
  // Klein returns JPEG bytes regardless of the base64 field being named
  // "image" -- verified live via magic-byte inspection (ffd8ff... = JPEG).
  const marked = Buffer.from(markAsAi(Uint8Array.from(imageBytes)));
  const uploaded = await uploadImageToCloudinary(marked, "image/jpeg", CLOUDINARY_FOLDER);
  const overlayText = request.overlayText?.trim();
  // The text printed on a source picture is left out of what the model sees and put back on the result.
  const keptOverlay = TEXT_OVERLAY.exec(request.sourceAssetUrl ?? "")?.[1];
  const url = overlayText
    ? applyTextOverlay(uploaded.url, overlayText)
    : keptOverlay
      ? uploaded.url.replace("/upload/", `/upload/${keptOverlay}/`)
      : uploaded.url;
  return {
    url,
    width: uploaded.width || dimensions.width,
    height: uploaded.height || dimensions.height,
    variantIndex,
  };
}

export const cloudflareImageProvider: ImageProvider = {
  id: "cloudflare",
  label: "Cloudflare Workers AI (FLUX.2 Klein)",

  async generate(request: ImageProviderRequest): Promise<ImageProviderResult> {
    if (isUnsafePicture(`${request.prompt} ${request.overlayText ?? ""}`))
      throw new UserError(UNSAFE_PICTURE_MESSAGE);
    const count = Math.max(1, request.count);
    const prompt = buildPrompt(request);
    const dimensions = imageDimensions({
      kind: request.operation === "thumbnail.generate" ? "thumbnail" : "image",
      aspectRatio: request.aspectRatio,
      quality: request.quality,
    });

    // image.variation always requires a source; image.generate may optionally
    // carry one too (a user-supplied reference image) -- both go through the
    // same real img2img path, since the model itself doesn't distinguish them.
    let sourceImage: SourceImage | undefined;
    if (request.operation === "image.variation" && !request.sourceAssetUrl) {
      throw new Error("Cloudflare image provider requires sourceAssetUrl for image.variation.");
    }
    if (request.sourceAssetUrl) {
      sourceImage = await fetchSourceImage(
        request.sourceAssetUrl.replace(TEXT_OVERLAY, "/upload/"),
      );
    }

    const assets = await Promise.all(
      Array.from({ length: count }, (_, variantIndex) =>
        generateOne(request, prompt, dimensions, variantIndex, sourceImage),
      ),
    );

    return { assets };
  },
};
