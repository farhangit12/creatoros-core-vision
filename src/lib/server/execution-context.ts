import { AsyncLocalStorage } from "node:async_hooks";

/** This request's `waitUntil`, for code that never sees the request (better-auth's background tasks). Without
 * it those tasks would hold up the answer. server.ts sets it, auth.ts and runInBackground read it. */
export const executionContextStorage = new AsyncLocalStorage<
  ((promise: Promise<unknown>) => void) | undefined
>();

/** Vercel puts `waitUntil` on the request. Elsewhere it is missing. */
export function getRequestWaitUntil(
  request: Request,
): ((promise: Promise<unknown>) => void) | undefined {
  return (request as unknown as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil;
}

/** Runs work after the response on Vercel; elsewhere it just runs without being waited for. */
export function runInBackground(promise: Promise<unknown>): void {
  const waitUntil = executionContextStorage.getStore();
  if (waitUntil) waitUntil(promise);
  else void promise;
}
