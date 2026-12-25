/**
 * Server-only boundary: provider adapters (providers/text/*, providers/image/*)
 * are the sole place that will ever hold real API keys / SDK clients (Phase 3G).
 * Everything above this layer — registry.ts, text-service.ts, image-service.ts,
 * and the server functions that will call them in Phase 3E — must go through
 * the TextProvider / ImageProvider interfaces below rather than importing a
 * provider module's internals directly.
 */
import type { ImageOperation, TextOperation } from "../operations";
import type { ImageQuality } from "../image-size";
import type { ChatMessage, TokenUsage } from "../types";

export interface TextProviderRequest {
  operation: TextOperation;
  model: string;
  messages?: ChatMessage[];
  prompt?: string;
  metadata?: Record<string, unknown>;
  /**
   * Wired by router.ts's withTimeout so a timed-out call actually aborts
   * the underlying fetch, instead of just abandoning the caller's wait
   * while the real request keeps running server-side (see router.ts's
   * PROVIDER_TIMEOUT_MS comment). Adapters that call fetch() directly
   * (groq.ts, openrouter.ts) should pass this through as the request's
   * `signal` option.
   */
  signal?: AbortSignal;
}

export interface TextProviderResult {
  content: string;
  finishReason: "stop" | "length" | "error";
  usage: TokenUsage;
}

export interface TextProvider {
  id: string;
  label: string;
  generate(request: TextProviderRequest): Promise<TextProviderResult>;
  /**
   * Optional: same contract as generate() but calls onDelta with each text
   * chunk as it arrives (chat only). The router falls back to generate() for
   * providers that don't implement it.
   */
  generateStream?(
    request: TextProviderRequest,
    onDelta: (text: string) => void,
  ): Promise<TextProviderResult>;
}

/**
 * Thrown by HTTP-based provider adapters (groq.ts, openrouter.ts) on a
 * non-2xx response, carrying the status code so callers (router.ts) can
 * classify failures as retryable (429/5xx) without string-matching error
 * messages.
 */
export class ProviderHttpError extends Error {
  status: number;
  /** How long the provider asked us to wait, when it said. */
  retryAfterMs: number | undefined;

  constructor(message: string, status: number, headers?: Headers) {
    super(message);
    this.name = "ProviderHttpError";
    this.status = status;
    const seconds = Number(headers?.get("retry-after"));
    this.retryAfterMs = seconds > 0 ? seconds * 1_000 : undefined;
  }
}

/** The caller stopped the request (e.g. the user pressed Stop). Never retried on a fallback provider and never charged. */
export class GenerationCancelledError extends Error {
  constructor() {
    super("Generation stopped.");
    this.name = "GenerationCancelledError";
  }
}

export interface ImageProviderRequest {
  operation: ImageOperation;
  model: string;
  prompt: string;
  count: number;
  aspectRatio: string;
  style?: string | undefined;
  sourceAssetId?: string;
  /**
   * Publicly fetchable URL of a source/reference image, resolved by the
   * caller so providers never need their own DB access (keeps the
   * server-only boundary above scoped to API keys / SDK clients only).
   * Required for image.variation (the asset being varied); optional for
   * image.generate (a user-supplied reference image for img2img).
   */
  sourceAssetUrl?: string;
  /**
   * Exact text the user wants rendered legibly in the output (e.g. a
   * thumbnail headline). Diffusion models render text unreliably, so
   * providers should composite this as a real text overlay (e.g. a
   * Cloudinary l_text transformation) instead of asking the model to draw
   * the characters itself.
   */
  overlayText?: string;
  /** "draft" makes a small, cheap picture to choose from. Full size by default. */
  quality?: ImageQuality;
  /** Called when the service is busy and the picture waits its turn. */
  onBusy?: (() => void) | undefined;
}

export interface ImageProviderAsset {
  url: string;
  width: number;
  height: number;
  variantIndex: number;
}

export interface ImageProviderResult {
  assets: ImageProviderAsset[];
}

export interface ImageProvider {
  id: string;
  label: string;
  generate(request: ImageProviderRequest): Promise<ImageProviderResult>;
}
