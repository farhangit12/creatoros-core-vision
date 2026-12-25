import { expect, it } from "vitest";
import { markAsAi } from "./ai-mark";

const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);
const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const SOURCE = "digitalsourcetype/trainedAlgorithmicMedia";

// Real 2 x 1 pictures, written by Pillow.
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGM8IWfDwMAAAAZEASSuLatKAAAAAElFTkSuQmCC";
const JPG =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVVaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wAARCAABAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCOiiikdB//2Q==";
const WEBP = "UklGRi4AAABXRUJQVlA4ICIAAABwAQCdASoCAAEAB0CWJaACdAF1AAD+4cC9t/hz4s/U9sAA";

it("puts the AI mark in a PNG, right after its header", () => {
  const marked = markAsAi(bytesOf(PNG));
  expect(text(marked)).toContain(SOURCE);
  expect(text(marked.slice(37, 41))).toBe("iTXt");
  expect(text(marked).endsWith(text(bytesOf(PNG).slice(33)))).toBe(true);
});

it("puts the AI mark in a JPEG, after its first block", () => {
  const marked = markAsAi(bytesOf(JPG));
  expect(text(marked)).toContain(`http://ns.adobe.com/xap/1.0/\0`);
  expect(text(marked)).toContain(SOURCE);
  expect(text(marked.slice(6, 10))).toBe("JFIF");
});

it("puts the AI mark in a WebP and corrects its length and size", () => {
  const marked = markAsAi(bytesOf(WEBP));
  expect(text(marked)).toContain(SOURCE);
  expect(text(marked.slice(12, 16))).toBe("VP8X");
  expect([marked[24], marked[27]]).toEqual([1, 0]); // Width and height, minus one.
  expect(new DataView(marked.buffer).getUint32(4, true)).toBe(marked.length - 8);
});

it("leaves other files alone", () => {
  const other = new TextEncoder().encode("<svg/>");
  expect(markAsAi(other)).toBe(other);
});
