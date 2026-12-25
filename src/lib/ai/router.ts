import { getTextProviderById, resolveOperation } from "./registry";
import {
  GenerationCancelledError,
  ProviderHttpError,
  type TextProvider,
  type TextProviderRequest,
  type TextProviderResult,
} from "./providers/types";
import type { TextOperation } from "./operations";
import { DAILY_AI_LIMIT_MESSAGE, UserError } from "@/lib/errors";
import { isDailyLimitMessage } from "@/lib/server/free-limits";
import { logger } from "@/lib/server/logger";
import { busyPause, waitInLine } from "./busy";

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

// Longest wait for one provider. Running out counts as retryable, so the next model gets a turn; the fetch is
// really cancelled through its AbortSignal.
const PROVIDER_TIMEOUT_MS = 55_000;

/** For pictures: limits our wait only, the request itself runs on. */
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

// Circuit breaker: after several failures in a row a model is skipped for a while, so nobody waits for one
// that is down. Each server instance keeps its own count.
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_RESET_MS = 30_000;
type Target = { provider: string; model: string };
const circuitState = new Map<string, { failures: number; openUntil: number }>();

function circuitKey(target: Target, operation: string): string {
  return `${target.provider}:${target.model}:${operation}`;
}

function isCircuitOpen(target: Target, operation: string): boolean {
  const entry = circuitState.get(circuitKey(target, operation));
  if (!entry) return false;
  if (entry.openUntil > 0 && Date.now() < entry.openUntil) return true;
  if (entry.openUntil > 0 && Date.now() >= entry.openUntil) {
    circuitState.delete(circuitKey(target, operation));
  }
  return false;
}

function recordCircuitOutcome(target: Target, operation: string, succeeded: boolean): void {
  const key = circuitKey(target, operation);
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
      message.includes("timed out") ||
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
  /** Overrides the primary model only (e.g. a caller-supplied model); fallbacks always use their configured model. */
  primaryModelOverride?: string,
  /** Streams text chunks (chat only). Once a chunk was delivered, a failure is NOT retried on the fallback (it would duplicate text). */
  onDelta?: (text: string) => void,
  /** Called each time it waits for a busy AI before trying again. `false` fails at once instead. */
  onBusy: (() => void) | false = () => {},
): Promise<RoutedTextResult> {
  let delivered = false;
  const trackedDelta = onDelta
    ? (text: string) => {
        delivered = true;
        onDelta(text);
      }
    : undefined;
  const config = resolveOperation(operation);
  const primary: Target = {
    provider: config.provider,
    model: primaryModelOverride ?? config.model,
  };
  const targets = [primary, ...(config.fallbacks ?? [])];
  const closed = targets.filter((target) => !isCircuitOpen(target, operation));
  const startedAt = Date.now();
  let failures: { target: Target; error: unknown }[] = [];

  // Every circuit open: still try the last one rather than refusing outright.
  let usable = closed.length > 0 ? closed : targets.slice(-1);
  for (let round = 1; ; round++) {
    failures = [];
    for (const target of usable) {
      try {
        const result = await generateWithTimeout(
          getTextProviderById(target.provider),
          { ...request, operation, model: target.model },
          PROVIDER_TIMEOUT_MS,
          `${target.provider}/${operation}`,
          trackedDelta,
        );
        recordCircuitOutcome(target, operation, true);
        return { result, ...target, fellBack: target !== primary };
      } catch (error) {
        // A user-initiated stop is not a provider failure: no fallback, no circuit penalty.
        if (error instanceof GenerationCancelledError) throw error;
        recordCircuitOutcome(target, operation, false);
        if (delivered || (target === primary && !isRetryableProviderError(error))) throw error;
        if (error instanceof ProviderHttpError && error.status === 404) {
          logger.warn("AI model returned 404 (removed or no access); trying the next one", {
            ...target,
            operation,
          });
        }
        failures.push({ target, error });
      }
    }
    const pause = onBusy
      ? busyPause(
          failures.map(({ error }) => error),
          round,
          startedAt,
        )
      : null;
    if (!onBusy || pause === null) break;
    onBusy();
    await waitInLine(pause, request.signal);
    usable = targets;
  }

  if (failures.every(({ error }) => error instanceof Error && isDailyLimitMessage(error.message))) {
    throw new UserError(DAILY_AI_LIMIT_MESSAGE);
  }
  throw new ProviderHttpError(
    failures
      .map(({ target, error }) => {
        const message = error instanceof Error ? error.message : String(error);
        return `${target.provider}/${target.model} failed: ${message}`;
      })
      .join(" | "),
    503,
  );
}
