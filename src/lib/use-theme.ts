import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getUserSettings, updateUserSettings } from "@/lib/server/settings";
import { applyTheme, themeNow, watchTheme, type ThemeSetting } from "@/lib/theme";

type Settings = Awaited<ReturnType<typeof getUserSettings>>;

/** The theme on screen, and the one way to change it. What this device already shows wins over the
 * account's saved theme, so nothing that loads later can switch it. */
export function useTheme() {
  const theme = useSyncExternalStore(watchTheme, themeNow, () => null) ?? "dark";
  const queryClient = useQueryClient();
  const saveFn = useServerFn(updateUserSettings);
  const change = async (next: ThemeSetting) => {
    applyTheme(next);
    try {
      await saveFn({ data: { theme: next } });
      queryClient.setQueryData<Settings>(
        ["user-settings"],
        (old) => old && { ...old, theme: next },
      );
    } catch {
      toast.error("The theme changed here, but couldn't be saved to your account.");
    }
  };
  return { theme, change };
}

/** On a device that has no theme yet, starts with the account's. */
export function useAccountTheme(saved: string | undefined) {
  useEffect(() => {
    if (saved && !themeNow()) applyTheme(saved as ThemeSetting);
  }, [saved]);
}
