/**
 * Real, Cloudinary-backed post-generation edits for Image Studio / Thumbnail
 * Studio's "Basic editing" panels. Pure URL construction -- Cloudinary renders
 * the derived asset on first request.
 *
 * Effect choice verified live against a real generated asset before wiring
 * up direction/labels (see session diagnostic): `e_gamma` positive values
 * measurably brighten, negative measurably darken; `e_fill_light` with
 * bias -100 measurably concentrates the lift on the image's darker tonal
 * range (near-zero effect on an already-bright test image, as expected for
 * a shadow-targeted adjustment) rather than guessed from docs alone.
 */

export interface ImageEditOptions {
  /** 0-100. Lifts shadow detail via Cloudinary's fill-light effect biased toward the shadow range. 0 = no effect. */
  shadows: number;
  /** -50 to 50. Real gamma adjustment: negative recovers/darkens blown highlights, positive brightens them. */
  highlights: number;
  /** AI 4x upscale (Cloudinary `e_upscale`) -- only applied when true; source must be under ~4.2MP. */
  upscale: boolean;
  /**
   * Cloudinary's AI Background Removal add-on (`e_background_removal`) --
   * verified live and enabled on this account (see session diagnostic: a
   * real generated asset came back with a cleanly removed background, not
   * an error or unchanged passthrough). Forces PNG output when active so
   * the removed area is genuinely transparent (alpha channel) rather than
   * flattened to a solid color, which JPEG can't represent.
   */
  removeBackground: boolean;
}

/** Size and file type of an exported picture. */
export interface PictureExport {
  format: "png" | "jpg" | "webp";
  size?: { width: number; height: number } | null;
  /** Makes the browser save the picture instead of opening it. */
  download: boolean;
}

/** The Cloudinary steps for these edits, "" when there are none. */
export function editSteps(edits: ImageEditOptions, out?: PictureExport): string {
  const steps: string[] = [];
  if (out) {
    const size = out.size ? `,w_${out.size.width},h_${out.size.height},c_fill` : "";
    steps.push(`f_${out.format}${size}${out.download ? ",fl_attachment" : ""}`);
  }
  if (edits.upscale) steps.push("e_upscale");
  if (edits.shadows > 0) steps.push(`e_fill_light:${Math.round(edits.shadows)}:-100`);
  if (edits.highlights !== 0) steps.push(`e_gamma:${Math.round(edits.highlights)}`);
  if (edits.removeBackground) steps.push("e_background_removal", "f_png");
  return steps.join("/");
}

/** Where the browser loads an edited picture from. Paid edits go through our server, which checks the plan
 * (server/picture.ts); the free ones need no check. */
export function editedPictureUrl(
  picture: { id: string; url: string },
  edits: ImageEditOptions,
  out?: PictureExport,
): string {
  if (!edits.upscale && !edits.removeBackground) {
    const steps = editSteps(edits, out);
    return steps ? picture.url.replace("/upload/", `/upload/${steps}/`) : picture.url;
  }
  const query = new URLSearchParams({
    id: picture.id,
    shadows: String(edits.shadows),
    highlights: String(edits.highlights),
    upscale: String(edits.upscale),
    removeBackground: String(edits.removeBackground),
  });
  if (out) {
    query.set("format", out.format);
    query.set("download", String(out.download));
    if (out.size) {
      query.set("width", String(out.size.width));
      query.set("height", String(out.size.height));
    }
  }
  return `/api/picture?${query}`;
}

/** The address to hand to another page. The paid edits only exist behind our own server address, which can't
 * be saved or used as a reference, so they are left out. */
export function sharedPictureUrl(picture: { id: string; url: string }, edits: ImageEditOptions) {
  return editedPictureUrl(picture, { ...edits, upscale: false, removeBackground: false });
}
