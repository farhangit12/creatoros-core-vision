import { expect, it } from "vitest";
import { checkAge } from "./age";

const today = new Date("2026-12-25T00:00:00Z");
const born = (year: number, month: number) => ({ year, month });

it("lets adults in without asking where they live", () => {
  expect(checkAge(born(1990, 5), undefined, today)).toBe("ok");
  expect(checkAge(born(2008, 11), undefined, today)).toBe("ok");
});

it("refuses anyone who may still be 15", () => {
  expect(checkAge(born(2010, 12), false, today)).toBe("too-young");
  expect(checkAge(born(2015, 1), undefined, today)).toBe("too-young");
});

it("asks 16 and 17 year olds about India, where the age is 18", () => {
  expect(checkAge(born(2010, 11), undefined, today)).toBeUndefined();
  expect(checkAge(born(2010, 11), false, today)).toBe("ok");
  expect(checkAge(born(2010, 11), true, today)).toBe("too-young");
  expect(checkAge(born(2008, 12), true, today)).toBe("too-young");
});
