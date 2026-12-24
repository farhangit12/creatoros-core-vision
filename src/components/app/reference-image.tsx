import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, UploadCloud, X } from "lucide-react";
import { Field } from "@/components/app/studio-kit";
import { PaidFeatureLock } from "@/components/app/paid-feature-gate";
import { Button } from "@/components/ui/button";
import { uploadFileToCloudinary } from "@/lib/files-upload-client";
import { getReferenceImageUploadSignature } from "@/lib/server/ai/image-studio";
import { cn } from "@/lib/utils";

const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_REFERENCE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// eslint-disable-next-line react-refresh/only-export-components
export function useReferenceImage() {
  const [preview, setPreview] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const getSignatureFn = useServerFn(getReferenceImageUploadSignature);

  async function upload(file: File) {
    if (!ALLOWED_REFERENCE_MIME_TYPES.has(file.type)) {
      toast.error("Reference image must be JPEG, PNG, or WebP.");
      return;
    }
    if (file.size > MAX_REFERENCE_IMAGE_BYTES) {
      toast.error("Reference image must be 8MB or smaller.");
      return;
    }
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      const result = await uploadFileToCloudinary(file, await getSignatureFn(), () => {});
      setUrl(result.url);
    } catch {
      toast.error("Couldn't upload that reference image. Try again.");
      setPreview(null);
    } finally {
      setUploading(false);
    }
  }

  return {
    preview,
    url,
    uploading,
    upload,
    /** Use an image that is already hosted. */
    use(hosted: string) {
      setUrl(hosted);
      setPreview(hosted);
    },
    clear() {
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      setUrl(null);
    },
  };
}

export function ReferenceImageField({
  image,
  enabled,
}: {
  image: ReturnType<typeof useReferenceImage>;
  enabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  return (
    <Field label="Reference image" hint="JPEG, PNG or WebP, up to 8MB.">
      <input
        ref={inputRef}
        type="file"
        aria-label="Reference image file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void image.upload(file);
          e.target.value = "";
        }}
      />
      <PaidFeatureLock enabled={enabled} label="reference image upload" className="flex">
        {image.preview ? (
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-2">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-xl">
              <img src={image.preview} alt="" className="size-full object-cover" />
              {image.uploading ? (
                <div className="absolute inset-0 grid place-items-center bg-black/50">
                  <Loader2 className="size-4 animate-spin text-white" />
                </div>
              ) : null}
            </div>
            <p className="flex-1 text-[13px] text-text-muted">
              {image.uploading ? "Uploading…" : "Ready"}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={image.clear}
              aria-label="Remove reference image"
            >
              <X className="size-4" />
            </Button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!enabled}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void image.upload(file);
            }}
            className={cn(
              "flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed text-[13px] text-text-muted transition-colors",
              dragOver
                ? "border-accent-brand/60 bg-accent-tint"
                : "border-border hover:border-accent-brand/40 hover:text-foreground",
            )}
          >
            <UploadCloud className="size-4" aria-hidden="true" />
            Drag or browse
          </button>
        )}
      </PaidFeatureLock>
    </Field>
  );
}
