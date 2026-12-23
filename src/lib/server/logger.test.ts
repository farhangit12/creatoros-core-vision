import { expect, it } from "vitest";
import { withoutQueryValues } from "./logger";

it("drops bound query values from the message and the stack, and keeps the SQL", () => {
  const raw = new Error(
    'Failed query: select "id" from "user" where "email" = $1\nparams: secret@example.com',
  );
  const clean = withoutQueryValues(raw) as Error;
  expect(clean.message).toContain("select");
  expect(`${clean.message}${clean.stack}`).not.toContain("secret@example.com");
  expect(clean.stack).toContain("logger.test");
});

it("leaves other errors alone", () => {
  const error = new Error("boom");
  expect(withoutQueryValues(error)).toBe(error);
});
