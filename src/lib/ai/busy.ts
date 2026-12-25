import { GenerationCancelledError, ProviderHttpError } from "./providers/types";
import { isDailyLimitMessage } from "@/lib/server/free-limits";

const MAX_ROUNDS = 3;
/** No new try starts later than this, so a person never waits minutes for an error. */
const MAX_WAIT_MS = 30_000;

/** Too many requests this minute, or a hiccup at the provider: worth trying again shortly. */
function isBusy(error: unknown): error is ProviderHttpError {
  return (
    error instanceof ProviderHttpError &&
    (error.status === 429 || error.status >= 500) &&
    !isDailyLimitMessage(error.message)
  );
}

/** How long to wait before the next try, or null when waiting won't help. */
export function busyPause(errors: unknown[], round: number, startedAt: number): number | null {
  const busy = errors.filter(isBusy);
  if (busy.length === 0 || round >= MAX_ROUNDS) return null;
  const pause = Math.min(...busy.map((e) => Math.max(1_000, e.retryAfterMs ?? round * 4_000)));
  return Date.now() - startedAt + pause > MAX_WAIT_MS ? null : pause;
}

/** Waits, unless the person presses Stop. */
export function waitInLine(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new GenerationCancelledError());
    const stop = () => {
      clearTimeout(timer);
      reject(new GenerationCancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
}
