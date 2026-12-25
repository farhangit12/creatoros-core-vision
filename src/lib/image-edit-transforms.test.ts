import { expect, it } from "vitest";
import { sharedPictureUrl, editedPictureUrl } from "./image-edit-transforms";

const picture = { id: "p1", url: "https://res.cloudinary.com/c/image/upload/v1/a.jpg" };
const none = { shadows: 0, highlights: 0, upscale: false, removeBackground: false };
const size = { width: 1080, height: 1920 };

it("leaves an unedited picture alone and does free edits without our server", () => {
  expect(editedPictureUrl(picture, none)).toBe(picture.url);
  expect(
    editedPictureUrl(picture, { ...none, shadows: 20 }, { format: "webp", size, download: true }),
  ).toBe(
    "https://res.cloudinary.com/c/image/upload/f_webp,w_1080,h_1920,c_fill,fl_attachment/e_fill_light:20:-100/v1/a.jpg",
  );
});

it("sends paid edits through our server", () => {
  const out = { format: "png", size, download: true } as const;
  expect(editedPictureUrl(picture, { ...none, upscale: true }, out)).toBe(
    "/api/picture?id=p1&shadows=0&highlights=0&upscale=true&removeBackground=false&format=png&download=true&width=1080&height=1920",
  );
  expect(editedPictureUrl(picture, { ...none, removeBackground: true })).toMatch(
    /^\/api\/picture\?/,
  );
});

it("hands other pages an address that can be saved", () => {
  expect(sharedPictureUrl(picture, { ...none, upscale: true, shadows: 20 })).toBe(
    "https://res.cloudinary.com/c/image/upload/e_fill_light:20:-100/v1/a.jpg",
  );
});
