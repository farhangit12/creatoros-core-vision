import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";
import { ZodError } from "zod";

import { renderErrorPage } from "./lib/error-page";
import { toClientError } from "./lib/errors";
import { logger } from "./lib/server/logger";
import { SIGNED_OUT_MESSAGE, announceSignedOut } from "./lib/signed-out";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    logger.error("Unhandled server error", undefined, error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Server functions send an error's message to the browser. Log the real one,
// and only let messages written for the user through (see lib/errors.ts).
// In the browser, an ended session opens one "Sign in again" window for every page.
const safeErrorMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (error instanceof Error && error.message === SIGNED_OUT_MESSAGE) announceSignedOut();
      throw error;
    }
  })
  .server(async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      const safe = toClientError(error);
      if (safe !== error && !(error instanceof ZodError)) {
        logger.error("Server function failed", undefined, error);
      }
      throw safe;
    }
  });

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, csrfMiddleware],
  functionMiddleware: [safeErrorMiddleware],
}));
