/** What the server answers when the session has ended. */
export const SIGNED_OUT_MESSAGE = "Not authenticated.";
const EVENT = "creatoros:signed-out";

/** Opens the "Sign in again" window (components/app/signed-out-dialog). */
export function announceSignedOut() {
  window.dispatchEvent(new Event(EVENT));
}

export function onSignedOut(run: () => void) {
  window.addEventListener(EVENT, run);
  return () => window.removeEventListener(EVENT, run);
}
