import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ProviderHttpError } from "@/lib/ai/providers/types";
import { AI_UNAVAILABLE_MESSAGE, GENERIC_ERROR_MESSAGE, UserError, toClientError } from "./errors";

const messageFor = (error: unknown) => (toClientError(error) as Error).message;

describe("toClientError", () => {
  it("keeps messages written for the user", () => {
    expect(messageFor(new UserError("Project not found."))).toBe("Project not found.");
  });

  it("hides SQL, keys and provider text", () => {
    expect(messageFor(new Error('Failed query: select * from "user"\nparams: a@b.co'))).toBe(
      GENERIC_ERROR_MESSAGE,
    );
    expect(messageFor(new Error("GROQ_API_KEY is not configured on the server."))).toBe(
      GENERIC_ERROR_MESSAGE,
    );
    expect(messageFor(new ProviderHttpError("org_123 over quota", 429))).toBe(
      AI_UNAVAILABLE_MESSAGE,
    );
  });

  it("turns a validation error into its first readable message", () => {
    const { error } = z
      .object({ name: z.string().min(1, "Name is required.") })
      .safeParse({ name: "" });
    expect(messageFor(error)).toBe("Name is required.");
  });

  it("passes redirects and not-found results through", () => {
    const redirect = new Response(null, { status: 307 });
    expect(toClientError(redirect)).toBe(redirect);
  });
});
