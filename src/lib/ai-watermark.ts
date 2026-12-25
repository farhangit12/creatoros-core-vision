/**
 * An invisible mark in the pixels, for when a website throws away the note in the file (ai-mark.ts). The
 * picture is divided into the same 96 by 96 grid whatever its size, and every cell is made a touch lighter or
 * darker in a fixed pattern. The eye doesn't see it; adding up all cells does. Because the grid follows the
 * picture, it survives re-saving and resizing. shortcut: cropping moves the grid and loses it; repeat the
 * pattern and search for its position if that ever matters.
 */
const GRID = 96;
const STRENGTH = 2; // Of 255, at the middle of a cell; it fades to nothing at the edges.
/** How far above chance the pattern has to stand out. Pictures without it stay near 0. */
const SURE = 5;

/** +1 or -1 for each cell: a fixed, random-looking pattern (xorshift). */
const PATTERN = (() => {
  let seed = 0x9e3779b9;
  return Int8Array.from({ length: GRID * GRID }, () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed & 1 ? 1 : -1;
  });
})();

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** Adds the mark to RGBA pixels in place. */
export function addWatermark({ data, width, height }: Pixels): void {
  // Column by column the fade is the same, so it is worked out once.
  const cellOf = (at: number, size: number) => Math.floor((at * GRID) / size);
  const fade = (at: number, size: number) => Math.sin(Math.PI * ((((at + 0.5) * GRID) / size) % 1));
  const columns = Float32Array.from({ length: width }, (_, x) => fade(x, width));
  const cells = Uint8Array.from({ length: width }, (_, x) => cellOf(x, width));
  for (let y = 0, i = 0; y < height; y++) {
    const row = cellOf(y, height) * GRID;
    const strength = STRENGTH * fade(y, height);
    for (let x = 0; x < width; x++, i += 4) {
      const change = strength * columns[x]! * PATTERN[row + cells[x]!]!;
      data[i]! += change;
      data[i + 1]! += change;
      data[i + 2]! += change;
    }
  }
}

/** How clearly the mark is there: around 0 without it. */
export function watermarkScore({ data, width, height }: Pixels): number {
  const sums = new Float64Array(GRID * GRID);
  const counts = new Uint32Array(GRID * GRID);
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.floor((y * GRID) / height) * GRID;
    for (let x = 0; x < width; x++, i += 4) {
      const cell = row + Math.floor((x * GRID) / width);
      sums[cell]! += data[i]! + data[i + 1]! + data[i + 2]!;
      counts[cell]!++;
    }
  }
  const light = sums.map((sum, i) => sum / (3 * Math.max(1, counts[i]!)));
  let match = 0;
  let spread = 0;
  // Each cell against its neighbours, so the picture itself mostly cancels out.
  for (let y = 1; y < GRID - 1; y++)
    for (let x = 1; x < GRID - 1; x++) {
      const i = y * GRID + x;
      const around = (light[i - 1]! + light[i + 1]! + light[i - GRID]! + light[i + GRID]!) / 4;
      const difference = Math.max(-1.2, Math.min(1.2, light[i]! - around)); // Hard edges in the picture must not outvote the rest.
      match += difference * PATTERN[i]!;
      spread += difference * difference;
    }
  return spread === 0 ? 0 : match / Math.sqrt(spread);
}

export const hasWatermark = (pixels: Pixels) => watermarkScore(pixels) > SURE;
