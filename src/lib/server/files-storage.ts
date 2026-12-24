import { createHash } from "node:crypto";
import { z } from "zod";

/**
 * The only module that reads CLOUDINARY_* env vars. CLOUDINARY_API_SECRET is
 * only ever used to compute a signature and never leaves this module.
 */
const TIMEOUT_MS = 15_000;

function getConfig(): { cloudName: string; apiKey: string; apiSecret: string } {
  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"];
  const apiKey = process.env["CLOUDINARY_API_KEY"];
  const apiSecret = process.env["CLOUDINARY_API_SECRET"];
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must all be configured on the server.",
    );
  }
  return { cloudName, apiKey, apiSecret };
}

// https://cloudinary.com/documentation/authentication_signatures
function signParams(params: Record<string, string>, apiSecret: string): string {
  const sorted = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1")
    .update(sorted + apiSecret)
    .digest("hex");
}

const usageSchema = z.object({
  credits: z.object({ usage: z.number(), limit: z.number().positive() }),
});

/** Share of the account's monthly Cloudinary credits that is used, 0 to 1. */
export async function getStorageCredits(): Promise<number> {
  const { cloudName, apiKey, apiSecret } = getConfig();
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/usage`, {
    headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}` },
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Cloudinary usage check failed (${response.status}).`);
  const { credits } = usageSchema.parse(await response.json());
  return credits.usage / credits.limit;
}

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: string;
  signature: string;
  publicId: string;
}

/** Cloudinary keeps the ending of a document only when it is part of the name. */
const DOCUMENT_ENDINGS: Record<string, string> = {
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};

/**
 * Signs one direct browser-to-Cloudinary upload. The browser never sees CLOUDINARY_API_SECRET -- only the
 * resulting signature, which is only valid for this exact name and time. The whole name is signed, not a
 * `folder`: Cloudinary accounts with "dynamic folders" may leave a folder out of the file's address, and
 * the address is how isUploadIn knows whose file it is.
 */
export function createUploadSignature(folder: string, mimeType = ""): UploadSignature {
  const { cloudName, apiKey, apiSecret } = getConfig();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const publicId = `${folder}/${crypto.randomUUID()}${DOCUMENT_ENDINGS[mimeType] ?? ""}`;
  const signature = signParams({ timestamp, public_id: publicId }, apiSecret);
  return { cloudName, apiKey, timestamp, signature, publicId };
}

/** True only for a URL actually hosted on this account's Cloudinary cloud
 * name -- used to guard avatar cleanup, since `user.image` can also be a
 * Google-hosted OAuth profile picture that must never be sent to our own
 * Cloudinary destroy endpoint. */
export function isOwnCloudinaryUrl(url: string): boolean {
  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"];
  if (!cloudName) return false;
  // Parse, don't substring-match: "https://evil.com/res.cloudinary.com/<cloud>/" must fail.
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.startsWith(`/${cloudName}/`)
    );
  } catch {
    return false;
  }
}

const PICTURE_URL =
  /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?:s--[^/]+--\/)?((?:[^/]+\/)*?)(v\d+\/)([^?#]+)$/;

/** Adds edit steps in front of the ones a picture already has, and signs the address the way Cloudinary's own
 * SDK does: https://cloudinary.com/documentation/delivery_url_signatures */
export function signedPictureUrl(url: string, steps: string): string {
  const [, base, existing = "", version, file] = PICTURE_URL.exec(url) ?? [];
  if (!base || !version || !file) throw new Error("Not a Cloudinary picture address.");
  const all = steps ? `${steps}/${existing}` : existing;
  const signature = createHash("sha1")
    .update(`${all}${file}${getConfig().apiSecret}`)
    .digest("base64url")
    .slice(0, 8);
  return `${base}s--${signature}--/${all}${version}${file}`;
}

/** The folder a user's uploads of one kind are signed for. Cloudinary puts it at the start of the
 * public_id, so it also proves who uploaded an asset. */
export function uploadFolder(
  kind: "files" | "avatars" | "chat-attachments" | "references",
  userId: string,
): string {
  return `creatoros-${kind}/${userId}`;
}

// https://res.cloudinary.com/<cloud>/<type>/upload/[<transformations>/]v<digits>/<folder>/<id>.<ext>
// -- the public_id is the folder-qualified path with the extension stripped.
const CLOUDINARY_URL_PUBLIC_ID_PATTERN = /\/upload\/(?:[^/]+\/)*v\d+\/(.+)\.[a-zA-Z0-9]+$/;

function publicIdFromUrl(url: string): string | undefined {
  return CLOUDINARY_URL_PUBLIC_ID_PATTERN.exec(url)?.[1];
}

/** True only for an asset on our cloud that was uploaded into `folder`. URLs come from the browser,
 * so this must pass before one is stored for, or deleted on behalf of, a user. */
export function isUploadIn(folder: string, url: string): boolean {
  return isOwnCloudinaryUrl(url) && publicIdFromUrl(url)?.startsWith(`${folder}/`) === true;
}

/** Deletes a Cloudinary asset given its full secure_url instead of a
 * separately-stored public_id -- used for the avatar, which has no
 * dedicated storageKey column. */
export async function deleteFromCloudinaryByUrl(url: string, resourceType: string): Promise<void> {
  const publicId = publicIdFromUrl(url);
  if (!publicId) return;
  await deleteFromCloudinary(publicId, resourceType);
}

/** Permanently deletes an asset from Cloudinary by its public_id. */
export async function deleteFromCloudinary(publicId: string, resourceType: string): Promise<void> {
  const { cloudName, apiKey, apiSecret } = getConfig();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = signParams({ public_id: publicId, timestamp }, apiSecret);

  const form = new FormData();
  form.append("public_id", publicId);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`,
    { method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  const json = (await response.json()) as { result?: string; error?: { message?: string } };
  if (!response.ok || (json.result !== "ok" && json.result !== "not found")) {
    const message =
      json.error?.message ?? `Cloudinary delete failed with status ${response.status}.`;
    throw new Error(message);
  }
}

interface CloudinaryUploadResult {
  url: string;
  width: number;
  height: number;
}

/** Stores generated image bytes and returns their public URL (Workers AI only returns raw bytes). */
export async function uploadImageToCloudinary(
  imageBytes: Buffer,
  mimeType: string,
  folder: string,
): Promise<CloudinaryUploadResult> {
  const { cloudName, apiKey, apiSecret } = getConfig();
  const dataUri = `data:${mimeType};base64,${imageBytes.toString("base64")}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const publicId = `${folder}/${crypto.randomUUID()}`;
  const signature = signParams({ timestamp, public_id: publicId }, apiSecret);

  const form = new FormData();
  form.append("file", dataUri);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("public_id", publicId);
  form.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const json = (await response.json()) as {
    secure_url?: string;
    width?: number;
    height?: number;
    error?: { message?: string };
  };

  if (!response.ok || !json.secure_url) {
    const message =
      json.error?.message ?? `Cloudinary upload failed with status ${response.status}.`;
    throw new Error(message);
  }

  return { url: json.secure_url, width: json.width ?? 0, height: json.height ?? 0 };
}

/** Best-effort delete: a failed call must not stop the user's own record from being deleted. */
export async function destroyImageFromCloudinary(url: string): Promise<void> {
  try {
    await deleteFromCloudinaryByUrl(url, "image");
  } catch {
    // The orphaned asset is harmless; the database row is the source of truth.
  }
}
