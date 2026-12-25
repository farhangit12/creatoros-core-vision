import "./lib/error-capture";

import { randomBytes } from "node:crypto";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { auth } from "./lib/auth";
import { cspNonceStorage } from "./lib/server/csp-nonce";
import { applySecurityHeaders } from "./lib/server/security-headers";
import { logger } from "./lib/server/logger";
import { executionContextStorage, getRequestWaitUntil } from "./lib/server/execution-context";
import { db } from "./db";
import { sql } from "drizzle-orm";

type ServerEntry = {
  fetch: (request: Request) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 turns an error thrown while rendering into a normal 500 answer, so try/catch around the call never sees
// it. error-capture.ts keeps the last error that was logged; that is how the real cause is found here.
async function detectSwallowedSsrError(response: Response): Promise<unknown | undefined> {
  if (response.status < 500) return undefined;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await response.clone().text();
    if (isH3SwallowedErrorBody(body)) {
      return consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`);
    }
  }
  // A page whose data failed to load comes back as a full HTML 500 page instead of h3's JSON.
  return consumeLastCapturedError() ?? new Error(`SSR error response (status ${response.status})`);
}

// One attempt that never throws: every kind of failure comes back as `{ error }`.
async function attemptSsrRender(
  request: Request,
): Promise<{ response: Response } | { error: unknown; swallowed: boolean }> {
  try {
    const handler = await getServerEntry();
    const response = await handler.fetch(request);
    const swallowedError = await detectSwallowedSsrError(response);
    if (swallowedError) return { error: swallowedError, swallowed: true };
    return { response };
  } catch (error) {
    return { error, swallowed: false };
  }
}

// A database connection that failed for a moment, for example while Neon wakes up. Kept narrow: other errors
// may not be safe to run twice.
const RETRYABLE_DB_ERROR_PATTERN =
  /query read timeout|timeout exceeded when trying to connect|ECONNRESET|ECONNREFUSED/i;

// drizzle-orm wraps the driver's error, so the real message is on `.cause`.
function isRetryableDbError(error: unknown, depth = 0): boolean {
  if (error == null || depth > 5) return false;
  const message = error instanceof Error ? error.message : String(error);
  if (RETRYABLE_DB_ERROR_PATTERN.test(message)) return true;
  const cause = error instanceof Error ? (error as { cause?: unknown }).cause : undefined;
  return isRetryableDbError(cause, depth + 1);
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const HEALTH_FRESH_MS = 30_000;
let healthyAt = 0;

/** GET /api/health: proves the server reaches the database. A good answer is reused for a moment, because
 * anyone can call this address. */
async function checkHealth(): Promise<Response> {
  try {
    if (Date.now() - healthyAt > HEALTH_FRESH_MS) {
      await db.execute(sql`SELECT 1`);
      healthyAt = Date.now();
    }
    return new Response(JSON.stringify({ status: "ok" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch (error) {
    logger.error("Health check DB connectivity failed", undefined, error);
    return new Response(JSON.stringify({ status: "error" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }
}

// These pages are the same for everyone (no session, no database), so Vercel's edge can keep a ready-made
// copy: visits then cost no server time. Every deploy starts with an empty cache. Never add a page here that
// reads the session or a cookie.
const PUBLIC_PAGES = new Set(["/", "/help", "/privacy", "/terms", "/accessibility"]);

export function cachePublicPage(request: Request, pathname: string, response: Response): void {
  if (request.method !== "GET" || response.status !== 200 || !PUBLIC_PAGES.has(pathname)) return;
  if (response.headers.has("set-cookie")) return;
  // Only Vercel reads this header; browsers still ask for a fresh page.
  response.headers.set("Vercel-CDN-Cache-Control", "max-age=86400, stale-while-revalidate=604800");
}

export default {
  async fetch(request: Request) {
    const requestId = crypto.randomUUID();
    const pathname = new URL(request.url).pathname;
    // Gives code deep inside better-auth this request's `waitUntil` (see execution-context.ts).
    const nonce = randomBytes(16).toString("base64");
    const response = await executionContextStorage.run(getRequestWaitUntil(request), () =>
      cspNonceStorage.run(nonce, () => handleRequest(request, pathname, requestId)),
    );
    const withSecurityHeaders = await applySecurityHeaders(response, nonce);
    cachePublicPage(request, pathname, withSecurityHeaders);
    withSecurityHeaders.headers.set("X-Request-Id", requestId);
    return withSecurityHeaders;
  },
};

async function handleRequest(
  request: Request,
  pathname: string,
  requestId: string,
): Promise<Response> {
  if (pathname === "/api/health") {
    return checkHealth();
  }
  if (pathname === "/api/chat/stream") {
    const { handleChatStream } = await import("./lib/server/ai/chat-stream");
    return handleChatStream(request, requestId);
  }
  if (pathname === "/api/picture") {
    const { handlePicture } = await import("./lib/server/picture");
    return handlePicture(request);
  }
  if (pathname.startsWith("/api/auth")) {
    // One retry, only for a database connection that failed for a moment. better-auth either throws or logs
    // the error and answers with an empty 500, so both are checked. The copy is taken first because a
    // request body can be read only once.
    const retryRequest = request.clone();
    let response: Response;
    try {
      response = await auth.handler(request);
    } catch (error) {
      logger.error("auth.handler failed", { requestId, pathname }, error);
      if (!isRetryableDbError(error)) throw error;
      logger.warn("Retrying auth.handler after a transient DB error (thrown)", {
        requestId,
        pathname,
      });
      try {
        return await auth.handler(retryRequest);
      } catch (retryError) {
        logger.error("auth.handler retry also failed", { requestId, pathname }, retryError);
        throw retryError;
      }
    }
    // The Google callback is never retried: it fails with a redirect, and its one-time login token is
    // already used up, so a second try could only fail (login.tsx shows the message).
    if (response.status >= 500) {
      const recovered = consumeLastCapturedError();
      // The recovered error can be better-auth's generic wrapper, so reads are retried without a match.
      // Changes need the exact match, because running them twice may not be safe.
      const shouldRetry = request.method === "GET" || isRetryableDbError(recovered);
      if (shouldRetry) {
        logger.warn("Retrying auth.handler after a transient DB error (swallowed)", {
          requestId,
          pathname,
          method: request.method,
        });
        return await auth.handler(retryRequest);
      }
      logger.error(
        "auth.handler returned 500 (not recognized as retryable)",
        { requestId, pathname },
        recovered,
      );
    }
    return response;
  }
  // Same single retry for pages, which look up the session in the same database. An error swallowed by h3 has
  // no reliable cause to match, so it is retried for reads only.
  const retrySsrRequest = request.clone();
  let result = await attemptSsrRender(request);
  const shouldRetry =
    "error" in result &&
    (result.swallowed ? request.method === "GET" : isRetryableDbError(result.error));
  if (shouldRetry) {
    logger.warn("Retrying SSR request after a transient error", { requestId, pathname });
    result = await attemptSsrRender(retrySsrRequest);
  }
  if ("error" in result) {
    logger.error("Unhandled request error", { requestId, pathname }, result.error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
  return result.response;
}
