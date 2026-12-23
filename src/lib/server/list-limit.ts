/** Safety cap for lists shown in full: far above normal use, so one huge account can't overload the
 * database or the browser. shortcut: older rows past this aren't shown, add paging when users get close. */
export const MAX_LIST_ROWS = 1000;
