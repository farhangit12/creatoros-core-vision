import { ZodError } from "zod";
import { ProviderHttpError } from "@/lib/ai/providers/types";

/** An error whose message is written for the user. Every other error reaches the browser as a generic message. */
export class UserError extends Error {}

export const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";
export const AI_UNAVAILABLE_MESSAGE =
  "The AI service is busy or unavailable. Try again in a minute.";

export const DAILY_AI_LIMIT_MESSAGE =
  "Today's free AI limit, shared by everyone, is used up. You weren't charged. Try again tomorrow.";

/** What a failed server function may tell the browser. Redirects and not-found results are not Errors and pass through. */
export function toClientError(error: unknown): unknown {
  if (!(error instanceof Error) || error instanceof UserError) return error;
  if (error instanceof ZodError) {
    return new UserError(error.issues[0]?.message ?? "Invalid request.");
  }
  if (error instanceof ProviderHttpError) return new UserError(AI_UNAVAILABLE_MESSAGE);
  return new UserError(GENERIC_ERROR_MESSAGE);
}
