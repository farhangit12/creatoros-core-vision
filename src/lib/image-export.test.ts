import { describe, expect, it } from "vitest";
import { applyColours, colourFilter, hasColours, wrapText } from "./image-export";

const none = { exposure: 0, contrast: 0, saturation: 0, warmth: 0 };
const run = (rgb: [number, number, number], c: Partial<typeof none>) => {
  const p = new Uint8ClampedArray([...rgb, 200]);
  applyColours(p, { ...none, ...c });
  return [...p];
};

describe("applyColours", () => {
  it("changes nothing at zero", () => expect(run([10, 120, 250], {})).toEqual([10, 120, 250, 200]));
  it("brightens and stops at white", () =>
    expect(run([100, 200, 0], { exposure: 50 })).toEqual([150, 255, 0, 200]));
  it("keeps greys grey when saturation changes", () =>
    expect(run([90, 90, 90], { saturation: -50 }).slice(0, 3)).toEqual([90, 90, 90]));
  it("warms towards red and never touches transparency", () => {
    const [r, , b, a] = run([120, 120, 120], { warmth: 50 });
    expect(r!).toBeGreaterThan(b!);
    expect(a).toBe(200);
  });
});

it("describes the same colours for the preview", () => {
  expect(colourFilter({ ...none, exposure: 10, warmth: -20 })).toBe(
    "brightness(1.1) contrast(1) saturate(1) sepia(20%) hue-rotate(-20deg)",
  );
  expect(hasColours(none)).toBe(false);
});

describe("wrapText", () => {
  const measure = (s: string) => s.length;
  it("wraps between words", () =>
    expect(wrapText("one two three", 7, measure)).toEqual(["one two", "three"]));
  it("breaks a word that cannot fit", () =>
    expect(wrapText("a abcdefgh", 4, measure)).toEqual(["a", "abcd", "efgh"]));
});
