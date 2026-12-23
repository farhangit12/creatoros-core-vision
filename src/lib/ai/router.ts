import { getFallbackTextProvider, getTextProvider, resolveOperation } from "./registry";
import {
  GenerationCancelledError,
  ProviderHttpError,
  type TextProvider,
  type TextProviderRequest,
  type TextProviderResult,
} from "./providers/types";
import type { TextOperation } from "./operations";
import { logger } from "@/lib/server/logger";

/**
 * Server-side provider-selection layer on top of the existing TextProvider
 * abstraction (providers/types.ts). Does not implement any provider itself --
 * it only decides which already-registered provider/model (from registry.ts)
 * to call, and retries with the configured fallback on an availability
 * failure. text-service.ts calls this instead of getTextProvider(...).generate()
 * directly so a fallback can occur without changing any TextService/server-fn
 * contract.
 */
export interface RoutedTextResult {
  result: TextProviderResult;
  provider: string;
  model: string;
  fellBack: boolean;
}

// Bounds how long this router waits on a single provider call. Well under a
// Workers request's hard ceiling, generous for real generation latency. A
// timeout rejects with a message containing "timeout", which
// isRetryableProviderError already classifies as retryable -- so it
// correctly triggers fallback instead of the request hanging indefinitely.
//
// Genuinely aborts the underlying fetch via the AbortSignal threaded into
// TextProviderRequest (providers/types.ts) and each adapter's fetch() call
// (groq.ts, openrouter.ts) -- this used to only bound the caller's wait
// while the real request kept running server-side. That gap turned out not
// to be theoretical: live-verified on the deployed Cloudflare Worker, a
// stalled Groq call was killed by Cloudflare's own "your Worker's code had
// hung" runtime protection before this router's own timeout ever got a
// chance to fire and fall back, taking the whole request down instead of
// degrading to OpenRouter. Wiring a real AbortSignal gives our own code
// first right of cancellation instead of relying on that platform-level
// killswitch.
const PROVIDER_TIMEOUT_MS = 55_000;

/** Generic version, still used by image-service.ts (Cloudflare Workers AI's
 * ImageProvider interface doesn't carry an AbortSignal today) -- only bounds
 * the caller's wait, same documented limitation as before for that path.
 * generateWithTimeout below is the text-provider-specific version that
 * actually cancels the underlying fetch. */
export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function generateWithTimeout(
  provider: TextProvider,
  request: TextProviderRequest,
  ms: number,
  label: string,
  onDelta?: (text: string) => void,
): Promise<TextProviderResult> {
  const outer = request.signal;
  if (outer?.aborted) throw new GenerationCancelledError();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  // The caller's signal (Stop button) aborts the real provider fetch too.
  const onOuterAbort = () => controller.abort();
  outer?.addEventListener("abort", onOuterAbort, { once: true });
  try {
    const signed = { ...request, signal: controller.signal };
    if (!onDelta) return await provider.generate(signed);
    if (provider.generateStream) return await provider.generateStream(signed, onDelta);
    // Provider can't stream: deliver the whole reply as a single delta.
    const result = await provider.generate(signed);
    if (result.content) onDelta(result.content);
    return result;
  } catch (error) {
    if (outer?.aborted) throw new GenerationCancelledError();
    if (controller.signal.aborted) {
      throw new Error(`${label} timed out after ${ms}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
  }
}

// Best-effort, per-isolate circuit breaker: after several consecutive
// failures for a given provider+operation, skip straight to fallback
// instead of paying the primary's latency/quota on a call likely to fail
// again. Explicitly NOT a distributed breaker -- Cloudflare Workers run many
// independent isolates with no shared memory, so this state only persists
// for one warm isolate's lifetime. Still a real, honest improvement over no
// breaker at all: a hot isolate serving repeated traffic stops hammering a
// provider that's currently down. Same "best-effort, storage-dependent"
// honesty pattern better-auth's own rate limiter uses for its in-memory
// fallback.
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_RESET_MS = 30_000;
const circuitState = new Map<string, { failures: number; openUntil: number }>();

function circuitKey(provider: string, operation: string): string {
  return `${provider}:${operation}`;
}

function isCircuitOpen(provider: string, operation: string): boolean {
  const entry = circuitState.get(circuitKey(provider, operation));
  if (!entry) return false;
  if (entry.openUntil > 0 && Date.now() < entry.openUntil) return true;
  if (entry.openUntil > 0 && Date.now() >= entry.openUntil) {
    circuitState.delete(circuitKey(provider, operation));
  }
  return false;
}

function recordCircuitOutcome(provider: string, operation: string, succeeded: boolean): void {
  const key = circuitKey(provider, operation);
  if (succeeded) {
    circuitState.delete(key);
    return;
  }
  const entry = circuitState.get(key) ?? { failures: 0, openUntil: 0 };
  entry.failures += 1;
  if (entry.failures >= CIRCUIT_FAILURE_THRESHOLD) {
    entry.openUntil = Date.now() + CIRCUIT_RESET_MS;
  }
  circuitState.set(key, entry);
}

/**
 * Only availability-shaped failures trigger a fallback: rate limits (429),
 * a 404 (the provider removed or no longer serves the configured model -- Groq
 * retired groq/compound-mini on 2026-09-21; failing over beats taking all text
 * AI down, and the caller logs it so the dead config is still noticed),
 * upstream 5xx, and transport-level failures (timeout/connection reset,
 * which surface as plain Error instances from fetch, not ProviderHttpError).
 * Anything else -- bad input, missing config, a provider explicitly
 * rejecting an unsupported operation -- is a real error and must propagate
 * unchanged, per the "do not blindly fall back" requirement.
 */
function isRetryableProviderError(error: unknown): boolean {
  if (error instanceof ProviderHttpError) {
    return error.status === 429 || error.status === 404 || error.status >= 500;
  }
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return (
      message.includes("fetch failed") ||
      message.includes("econnreset") ||
      message.includes("econnrefused") ||
      message.includes("timeout") ||
      message.includes("temporarily rate-limited") ||
      message.includes("rate limit") ||
      message.includes("rate-limited") ||
      message.includes("unavailable")
    );
  }
  return false;
}

export async function generateText(
  operation: TextOperation,
  request: Omit<TextProviderRequest, "operation" | "model">,
  /** Overrides the primary model only (e.g. a caller-supplied model); the fallback always uses its configured model. */
  primaryModelOverride?: string,
  /** Streams text chunks (chat only). Once a chunk was delivered, a failure is NOT retried on the fallback (it would duplicate text). */
  onDelta?: (text: string) => void,
): Promise<RoutedTextResult> {
  let delivered = false;
  const trackedDelta = onDelta
    ? (text: string) => {
        delivered = true;
        onDelta(text);
      }
    : undefined;
  const config = resolveOperation(operation);
  const primaryProvider = getTextProvider(operation);
  const primaryModel = primaryModelOverride ?? config.model;
  const fallback = config.fallback;

  const openCircuitFallback =
    fallback && isCircuitOpen(config.provider, operation)
      ? getFallbackTextProvider(operation)
      : undefined;
  if (fallback && openCircuitFallback) {
    const result = await generateWithTimeout(
      openCircuitFallback,
      { ...request, operation, model: fallback.model },
      PROVIDER_TIMEOUT_MS,
      `${fallback.provider}/${operation}`,
      trackedDelta,
    );
    recordCircuitOutcome(fallback.provider, operation, true);
    return { result, provider: fallback.provider, model: fallback.model, fellBack: true };
  }

  try {
    const result = await generateWithTimeout(
      primaryProvider,
      { ...request, operation, model: primaryModel },
      PROVIDER_TIMEOUT_MS,
      `${config.provider}/${operation}`,
      trackedDelta,
    );
    recordCircuitOutcome(config.provider, operation, true);
    return { result, provider: config.provider, model: primaryModel, fellBack: false };
  } catch (primaryError) {
    // A user-initiated stop is not a provider failure: no fallback, no circuit penalty.
    if (primaryError instanceof GenerationCancelledError) throw primaryError;
    recordCircuitOutcome(config.provider, operation, false);
    const fallbackProvider = fallback ? getFallbackTextProvider(operation) : undefined;

    if (delivered || !fallback || !fallbackProvider || !isRetryableProviderError(primaryError)) {
      throw primaryError;
    }
    if (primaryError instanceof ProviderHttpError && primaryError.status === 404) {
      logger.warn("AI primary model returned 404 (removed or no access); using fallback", {
        provider: config.provider,
        model: primaryModel,
        operation,
      });
    }

    try {
      const result = await generateWithTimeout(
        fallbackProvider,
        { ...request, operation, model: fallback.model },
        PROVIDER_TIMEOUT_MS,
        `${fallback.provider}/${operation}`,
        trackedDelta,
      );
      recordCircuitOutcome(fallback.provider, operation, true);
      return { result, provider: fallback.provider, model: fallback.model, fellBack: true };
    } catch (fallbackError) {
      if (fallbackError instanceof GenerationCancelledError) throw fallbackError;
      recordCircuitOutcome(fallback.provider, operation, false);
      const primaryMessage =
        primaryError instanceof Error ? primaryError.message : String(primaryError);
      const fallbackMessage =
        fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      throw new ProviderHttpError(
        `Primary provider "${config.provider}" failed: ${primaryMessage}. Fallback provider "${fallback.provider}" also failed: ${fallbackMessage}.`,
        503,
      );
    }
  }
}
