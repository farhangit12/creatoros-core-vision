import { useEffect } from "react";
import { useRouteContext } from "@tanstack/react-router";
import { readDraft, writeDraft } from "@/lib/drafts";

/**
 * Keeps unsent text on this device and puts it back when the page opens again. `value` is null while there is
 * nothing worth keeping. With `skip` (the page opens with other content) the kept text is replaced instead.
 */
export function useDraft<T>(
  name: string,
  value: T | null,
  restore: (kept: T) => void,
  skip = false,
) {
  const { user } = useRouteContext({ from: "/_app" });
  // Runs before the saving effect below, which would otherwise clear it with the empty page.
  useEffect(() => {
    const kept = skip ? null : readDraft<T>(user.id, name);
    if (kept !== null) restore(kept);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const json = JSON.stringify(value);
  useEffect(() => writeDraft(user.id, name, JSON.parse(json)), [user.id, name, json]);
}
