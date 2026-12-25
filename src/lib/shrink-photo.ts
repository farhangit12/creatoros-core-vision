/** Longest side kept: enough for a full-screen picture on a large monitor. */
const MAX_SIDE = 2560;
const SMALL_ENOUGH_BYTES = 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * A smaller copy of a large photo, made in the browser before upload. It keeps the name and the file type, and
 * loses the camera's hidden data, such as the place. Anything else, or a photo that can't be read, comes back as it is.
 */
export async function shrinkPhoto(file: File, maxSide = MAX_SIDE): Promise<File> {
  if (!PHOTO_TYPES.includes(file.type) || file.size <= SMALL_ENOUGH_BYTES) return file;
  try {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, file.type, 0.86));
    // A browser that can't write this type answers with another one.
    if (!blob || blob.type !== file.type || blob.size >= file.size) return file;
    return new File([blob], file.name, { type: file.type });
  } catch {
    return file;
  }
}
