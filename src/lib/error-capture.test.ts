import { expect, it } from "vitest";
import { describeError } from "./error-capture";

it("never writes the values of a failed query to the log, at any depth", () => {
  const query = () => new Error("Failed query: select $1\nparams: private text");
  for (const error of [query(), new Error("Page failed", { cause: query() })]) {
    expect(describeError(error)).toContain("Failed query");
    expect(describeError(error)).not.toContain("private text");
  }
});
