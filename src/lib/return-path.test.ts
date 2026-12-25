import { expect, it } from "vitest";
import { returnPath } from "./return-path";

it("goes back to a page of this app", () => {
  expect(returnPath("/projects")).toBe("/projects");
  expect(returnPath("/settings?section=Security")).toBe("/settings?section=Security");
});

it.each([
  undefined,
  "",
  "/",
  "//evil.test",
  "/\\evil.test",
  "/\t/evil.test",
  "/\n/evil.test",
  "https://evil.test",
  "javascript:alert(1)",
  "/login?next=/login",
  "/api/auth/sign-out",
  "/a/../login",
  `/${"a".repeat(600)}`,
])("never leaves the app: %j", (next) => {
  expect(returnPath(next)).toBe("/dashboard");
});
