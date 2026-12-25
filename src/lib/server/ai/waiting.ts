import { GENERIC_ERROR_MESSAGE, UserError, toClientError } from "@/lib/errors";
import { logger } from "@/lib/server/logger";

/**
 * Answers a studio request in two steps, so the page can say when the AI is busy: `waiting` turns true the
 * first time the work has to wait its turn (false if it never does), `outcome` follows when it is finished.
 * Both travel in one response. Errors after the first step skip start.ts's safety net, so they are made
 * safe to show here.
 */
export function withWaitingSignal<T>(work: (onBusy: () => void) => Promise<T>) {
  let signal: (busy: boolean) => void = () => {};
  const waiting = new Promise<boolean>((resolve) => (signal = resolve));
  const outcome = work(() => signal(true))
    .then(
      (result): { result: T } | { error: string } => ({ result }),
      (error: unknown) => {
        const safe = toClientError(error);
        if (!(error instanceof UserError)) logger.error("Studio request failed", undefined, error);
        return { error: safe instanceof Error ? safe.message : GENERIC_ERROR_MESSAGE };
      },
    )
    .finally(() => signal(false));
  return { waiting, outcome };
}
