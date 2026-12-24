import type { UploadSignature } from "@/lib/server/files-storage";
import { classifyMimeType } from "@/lib/files";
import { reportClientError } from "@/lib/sentry-client";

export interface CloudinaryUploadResult {
  url: string;
  storageKey: string;
  resourceType: string;
  /** Cloudinary's own real, server-side-detected file format (e.g. "jpg",
   * "pdf") -- not the browser-reported File.type, which is derived from the
   * filename and doesn't verify actual content. Used server-side to catch a
   * mismatch (a real MIME-spoofing signal), since the browser's own claim
   * can't be trusted on its own. */
  format?: string;
  width?: number;
  height?: number;
}

/**
 * Uploads a File directly from the browser to Cloudinary using a
 * server-issued signature (see getUploadSignature in lib/server/files.ts).
 * Uses XMLHttpRequest instead of fetch specifically to get real upload
 * progress events -- fetch has no upload-progress API.
 */
export function uploadFileToCloudinary(
  file: File,
  signature: UploadSignature,
  onProgress: (percent: number) => void,
): Promise<CloudinaryUploadResult> {
  const classification = classifyMimeType(file.type);
  const resourceType = classification?.resourceType ?? "raw";

  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", signature.apiKey);
    form.append("timestamp", signature.timestamp);
    form.append("public_id", signature.publicId);
    form.append("signature", signature.signature);

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${signature.cloudName}/${resourceType}/upload`,
    );

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };

    xhr.onload = () => {
      let json: {
        secure_url?: string;
        public_id?: string;
        resource_type?: string;
        format?: string;
        width?: number;
        height?: number;
        error?: { message?: string };
      };
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("Cloudinary returned an unreadable response."));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || !json.secure_url || !json.public_id) {
        const error = new Error(json.error?.message ?? `Upload failed with status ${xhr.status}.`);
        reportClientError(error);
        reject(error);
        return;
      }
      resolve({
        url: json.secure_url,
        storageKey: json.public_id,
        resourceType: json.resource_type ?? resourceType,
        ...(json.format !== undefined ? { format: json.format } : {}),
        ...(json.width !== undefined ? { width: json.width } : {}),
        ...(json.height !== undefined ? { height: json.height } : {}),
      });
    };

    xhr.onerror = () =>
      reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(form);
  });
}
