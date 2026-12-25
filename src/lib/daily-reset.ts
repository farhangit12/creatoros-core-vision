/** Daily credits start again at midnight UTC, the clock the free AI services use. */
export function nextReset(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** "in about 5 hours": true everywhere, for messages written on the server. */
export function untilReset(now = new Date()): string {
  const hours = Math.round((nextReset(now).getTime() - now.getTime()) / 3_600_000);
  return hours < 1 ? "in less than an hour" : `in about ${hours} hour${hours === 1 ? "" : "s"}`;
}

/** The reset on the reader's own clock, like "5:30 AM". Browser only. */
export function resetTimeHere(): string {
  return nextReset().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
