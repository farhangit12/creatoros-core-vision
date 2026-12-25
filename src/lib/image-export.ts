import { markAsAi } from "@/lib/ai-mark";
import { addWatermark } from "@/lib/ai-watermark";

/**
 * Exports an edited picture exactly as the preview shows it, in the browser: no server
 * work and no image-service quota. The CSS filter functions are repeated as pixel maths
 * because Safari has no canvas `filter`.
 */

export type Colours = {
  /** All -50 to 50. */
  exposure: number;
  contrast: number;
  saturation: number;
  warmth: number;
};

export type OverlayText = {
  text: string;
  fontSize: number;
  /** Two letters: Top/Middle/Bottom, then Left/Centre/Right. */
  position: string;
  /** Width the font size was chosen at, so the text keeps its proportion. */
  previewWidth: number;
};

export function hasColours(c: Colours): boolean {
  return c.exposure !== 0 || c.contrast !== 0 || c.saturation !== 0 || c.warmth !== 0;
}

/** The same colours as a CSS filter, for the preview. */
export function colourFilter({ exposure, contrast, saturation, warmth }: Colours): string {
  return [
    `brightness(${1 + exposure / 100})`,
    `contrast(${1 + contrast / 100})`,
    `saturate(${1 + saturation / 100})`,
    warmth !== 0 ? `sepia(${Math.abs(warmth)}%)` : "",
    warmth < 0 ? `hue-rotate(${warmth}deg)` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

type Matrix = [number, number, number, number, number, number, number, number, number];

// Matrices from the CSS Filter Effects specification.
function saturateMatrix(s: number): Matrix {
  return [
    0.213 + 0.787 * s,
    0.715 - 0.715 * s,
    0.072 - 0.072 * s,
    0.213 - 0.213 * s,
    0.715 + 0.285 * s,
    0.072 - 0.072 * s,
    0.213 - 0.213 * s,
    0.715 - 0.715 * s,
    0.072 + 0.928 * s,
  ];
}

function sepiaMatrix(amount: number): Matrix {
  const k = 1 - amount;
  return [
    0.393 + 0.607 * k,
    0.769 - 0.769 * k,
    0.189 - 0.189 * k,
    0.349 - 0.349 * k,
    0.686 + 0.314 * k,
    0.168 - 0.168 * k,
    0.272 - 0.272 * k,
    0.534 - 0.534 * k,
    0.131 + 0.869 * k,
  ];
}

function hueMatrix(degrees: number): Matrix {
  const c = Math.cos((degrees * Math.PI) / 180);
  const s = Math.sin((degrees * Math.PI) / 180);
  return [
    0.213 + c * 0.787 - s * 0.213,
    0.715 - c * 0.715 - s * 0.715,
    0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143,
    0.715 + c * 0.285 + s * 0.14,
    0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787,
    0.715 - c * 0.715 + s * 0.715,
    0.072 + c * 0.928 + s * 0.072,
  ];
}

/** Applies the colours to RGBA pixels in place. */
export function applyColours(pixels: Uint8ClampedArray, colours: Colours): void {
  const matrices: Matrix[] = [];
  if (colours.saturation !== 0) matrices.push(saturateMatrix(1 + colours.saturation / 100));
  if (colours.warmth !== 0) matrices.push(sepiaMatrix(Math.abs(colours.warmth) / 100));
  if (colours.warmth < 0) matrices.push(hueMatrix(colours.warmth));

  // Brightness and contrast treat each channel alone, so one lookup covers both.
  const levels = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const bright = Math.min(255, i * (1 + colours.exposure / 100));
    levels[i] = (bright - 127.5) * (1 + colours.contrast / 100) + 127.5;
  }

  for (let i = 0; i < pixels.length; i += 4) {
    let r = levels[pixels[i]!]!;
    let g = levels[pixels[i + 1]!]!;
    let b = levels[pixels[i + 2]!]!;
    for (const m of matrices) {
      const nr = m[0] * r + m[1] * g + m[2] * b;
      const ng = m[3] * r + m[4] * g + m[5] * b;
      const nb = m[6] * r + m[7] * g + m[8] * b;
      r = Math.min(255, Math.max(0, nr));
      g = Math.min(255, Math.max(0, ng));
      b = Math.min(255, Math.max(0, nb));
    }
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
  }
}

/** Splits text into lines no wider than `max`; a word that is too long is broken. */
export function wrapText(text: string, max: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= max) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && measure(line + char) > max) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawText(ctx: CanvasRenderingContext2D, o: OverlayText) {
  const { width, height } = ctx.canvas;
  const scale = width / o.previewWidth;
  const size = o.fontSize * scale;
  const margin = 12 * scale;
  const lineHeight = size * 1.25;
  ctx.font = `500 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  const lines = wrapText(o.text, width - margin * 2, (s) => ctx.measureText(s).width);
  const [row, column] = [o.position[0], o.position[1]];
  ctx.textAlign = column === "L" ? "left" : column === "R" ? "right" : "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgb(0 0 0 / 0.7)";
  ctx.shadowBlur = 6 * scale;
  ctx.shadowOffsetY = scale;
  const x = column === "L" ? margin : column === "R" ? width - margin : width / 2;
  const block = lines.length * lineHeight;
  const top = row === "T" ? margin : row === "B" ? height - margin - block : (height - block) / 2;
  lines.forEach((line, i) => ctx.fillText(line, x, top + lineHeight * (i + 0.5)));
}

/** Large enough to read, on the left (YouTube prints the video length on the right). */
function drawAiLabel(ctx: CanvasRenderingContext2D, atTop: boolean) {
  const { width, height } = ctx.canvas;
  const size = Math.max(12, Math.min(width, height) * 0.035);
  ctx.font = `500 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "transparent";
  const box = {
    x: size,
    y: atTop ? size : height - size * 2.8,
    w: ctx.measureText(AI_LABEL).width + size * 1.4,
  };
  ctx.fillStyle = "rgb(0 0 0 / 0.72)";
  ctx.fillRect(box.x, box.y, box.w, size * 1.8);
  ctx.fillStyle = "#fff";
  ctx.fillText(AI_LABEL, box.x + size * 0.7, box.y + size * 0.92);
}

export const AI_LABEL = "AI-generated";

const MIME: Record<string, string> = { jpg: "image/jpeg", webp: "image/webp", png: "image/png" };

/** Draws the edited picture, marks the file as made by AI and downloads it. `url` must already have the wanted pixel size. */
export async function downloadEdited(
  url: string,
  options: {
    format: string;
    name: string;
    /** Print "AI-generated" on the picture. */
    label: boolean;
    colours?: Colours;
    text?: OverlayText;
    ratio?: string;
  },
): Promise<void> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();

  // Keep the middle of the picture when a different shape was chosen.
  let width = image.naturalWidth;
  let height = image.naturalHeight;
  if (options.ratio) {
    const [a, b] = options.ratio.split(":").map(Number);
    const shape = (a ?? 1) / (b ?? 1);
    if (width / height > shape) width = Math.round(height * shape);
    else height = Math.round(width / shape);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  ctx.drawImage(image, (width - image.naturalWidth) / 2, (height - image.naturalHeight) / 2);
  if (options.colours && hasColours(options.colours)) {
    const data = ctx.getImageData(0, 0, width, height);
    applyColours(data.data, options.colours);
    ctx.putImageData(data, 0, 0);
  }
  if (options.text?.text.trim()) drawText(ctx, options.text);
  // Never on top of the person's own text.
  if (options.label)
    drawAiLabel(ctx, Boolean(options.text?.text.trim()) && options.text?.position[0] === "B");

  // Last, so nothing is drawn over it.
  const pixels = ctx.getImageData(0, 0, width, height);
  addWatermark(pixels);
  ctx.putImageData(pixels, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, MIME[options.format] ?? "image/png", 0.92),
  );
  if (!blob) throw new Error("The picture could not be saved.");
  // A browser that cannot write WebP returns PNG, so name the file after what it is.
  const extension = blob.type === "image/jpeg" ? "jpg" : (blob.type.split("/")[1] ?? "png");
  const marked = markAsAi(new Uint8Array(await blob.arrayBuffer()));
  const href = URL.createObjectURL(new Blob([marked], { type: blob.type }));
  const link = document.createElement("a");
  link.href = href;
  link.download = `${options.name}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
