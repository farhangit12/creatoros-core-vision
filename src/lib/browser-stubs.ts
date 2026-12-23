/**
 * Browser stand-ins for Node-only modules (vite.config.ts swaps them in for
 * client code only, never for the server). src/lib/server/*.ts files export
 * server functions next to code that imports the database, and dev-mode Vite
 * still loads those imports in the browser, where they don't exist. Nothing
 * here is ever meant to run.
 */
const serverOnly = (): never => {
  throw new Error("This module is server-only and is stubbed in the browser.");
};

// pg
export class Pool {
  on(): this {
    return this;
  }
  connect = serverOnly;
  query = serverOnly;
}
export class Client extends Pool {}

// node:crypto
export const createHash = serverOnly;

// node:async_hooks
export class AsyncLocalStorage {
  run = serverOnly;
  getStore(): undefined {
    return undefined;
  }
}

export default { Pool, Client };
