import { AsyncLocalStorage } from "node:async_hooks";

/** The one-time password of the page being rendered. Set in server.ts, read in router.tsx. */
export const cspNonceStorage = new AsyncLocalStorage<string>();
