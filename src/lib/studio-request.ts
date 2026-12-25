/** Reads the two-step answer of a studio request (server/ai/waiting.ts). */
export async function finishStudioRequest<T>(
  answer: Promise<{
    waiting: Promise<boolean>;
    outcome: Promise<{ result: T } | { error: string }>;
  }>,
  setWaiting: (busy: boolean) => void,
): Promise<T> {
  setWaiting(false);
  const { waiting, outcome } = await answer;
  void waiting.then((busy) => busy && setWaiting(true));
  const done = await outcome;
  if ("error" in done) throw new Error(done.error);
  return done.result;
}
