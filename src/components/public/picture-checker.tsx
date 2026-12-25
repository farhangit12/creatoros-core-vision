import { useState } from "react";
import { saysMadeByAi } from "@/lib/ai-mark";
import { hasWatermark } from "@/lib/ai-watermark";

/** Reads a picture in the browser; nothing is uploaded. */
async function check(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  // The mark follows the picture's shape, so a smaller copy reads the same and is quicker on a phone.
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available.");
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  if (hasWatermark(ctx.getImageData(0, 0, canvas.width, canvas.height)))
    return "Yes. This picture carries our invisible mark, so it was made with AI in CreatorOS AI.";
  if (saysMadeByAi(new Uint8Array(await file.arrayBuffer())))
    return "The file says it was made with AI, here or in another tool.";
  return "No mark found. That doesn't prove it wasn't made with AI: cropping or heavy editing removes the mark.";
}

export function PictureChecker() {
  const [answer, setAnswer] = useState("");
  return (
    <div>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Picture to check"
        className="block w-full min-h-11 cursor-pointer text-[14px] file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border file:border-border-strong file:bg-transparent file:px-4 file:text-foreground"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setAnswer("Checking…");
          setAnswer(
            await check(file).catch(() => "We couldn't open that file. Try a JPG, PNG or WebP."),
          );
        }}
      />
      <p role="status" className="mt-2 text-foreground">
        {answer}
      </p>
    </div>
  );
}
