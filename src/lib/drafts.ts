// Unsent text, kept in this browser so that leaving a page or being signed out doesn't lose it.
// Stored per person, forgotten after a week and removed on sign-out.
const PREFIX = "creatoros-draft:";
const KEEP_MS = 7 * 24 * 60 * 60_000;

const keyOf = (userId: string, name: string) => `${PREFIX}${userId}:${name}`;

export function readDraft<T>(userId: string, name: string): T | null {
  try {
    const raw = localStorage.getItem(keyOf(userId, name));
    if (!raw) return null;
    const { at, value } = JSON.parse(raw) as { at: number; value: T };
    return Date.now() - at < KEEP_MS ? value : null;
  } catch {
    return null; // Storage blocked, or not something this version wrote.
  }
}

/** `null` forgets the draft. */
export function writeDraft(userId: string, name: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(keyOf(userId, name));
    else localStorage.setItem(keyOf(userId, name), JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Storage blocked or full: the text still works, it just isn't kept.
  }
}

/** On sign-out: the next person on this device must not find them. */
export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
