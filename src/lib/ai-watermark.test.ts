import { describe, expect, it } from "vitest";
import { addWatermark, hasWatermark, watermarkScore } from "./ai-watermark";

/** A picture with soft shapes and some grain. */
function picture(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i += 4) {
      const light = 120 + 60 * Math.sin(x / 90) * Math.cos(y / 70) + ((x * 7919 + y * 104729) % 11);
      data.set([light, light * 0.9, light * 0.7, 255], i);
    }
  return { data, width, height };
}

/** Every second pixel of every second row, averaged with its neighbours: half the size. */
function halve({ data, width, height }: ReturnType<typeof picture>) {
  const small = picture(width / 2, height / 2);
  for (let y = 0; y < height / 2; y++)
    for (let x = 0; x < width / 2; x++)
      for (let c = 0; c < 3; c++) {
        const at = (dx: number, dy: number) => data[((y * 2 + dy) * width + x * 2 + dx) * 4 + c]!;
        small.data[(y * small.width + x) * 4 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
      }
  return small;
}

describe("the invisible mark", () => {
  it("is found after adding it, also at half the size, and not in other pictures", () => {
    const image = picture(1024, 576);
    expect(hasWatermark(image)).toBe(false);
    addWatermark(image);
    expect(watermarkScore(image)).toBeGreaterThan(20);
    expect(hasWatermark(halve(image))).toBe(true);
  });

  it("changes no pixel by more than two steps of 255, and never the transparency", () => {
    const before = picture(640, 360);
    const after = picture(640, 360);
    addWatermark(after);
    let most = 0;
    after.data.forEach((value, i) => (most = Math.max(most, Math.abs(value - before.data[i]!))));
    expect(most).toBeLessThanOrEqual(2);
    expect(after.data.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
  });
});
