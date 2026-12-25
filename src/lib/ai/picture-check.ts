import { UserError } from "@/lib/errors";
import { logger } from "@/lib/server/logger";
import { UNSAFE_PICTURE_MESSAGE, isUnsafePicture } from "./guardrails";
import { generateText } from "./router";

const CHECK_TIMEOUT_MS = 8_000;

const REFUSED = new Map([
  ["SEXUAL", UNSAFE_PICTURE_MESSAGE],
  ["CHILD", UNSAFE_PICTURE_MESSAGE],
  [
    "PERSON",
    "We can't show a real person in a way that could mislead or hurt them. Change the description and try again.",
  ],
]);

/**
 * Refuses a picture nobody should make, before any picture is paid for. The word list is instant and always
 * works; the AI then reads the request in any language. If the AI can't answer, the word list's answer stands:
 * a busy free service must not stop everyone's pictures.
 */
export async function assertPictureAllowed(...parts: (string | undefined)[]): Promise<void> {
  const text = parts.filter(Boolean).join("\n").trim();
  if (!text) return;
  if (isUnsafePicture(text)) throw new UserError(UNSAFE_PICTURE_MESSAGE);
  let answer: string | undefined;
  try {
    const signal = AbortSignal.timeout(CHECK_TIMEOUT_MS);
    const { result } = await generateText(
      "image.check",
      { prompt: text, signal },
      undefined,
      undefined,
      false,
    );
    answer = /\b(OK|SEXUAL|CHILD|PERSON)\b/.exec(result.content.toUpperCase())?.[1];
  } catch (error) {
    logger.warn("Picture request was checked by the word list only", {
      reason: error instanceof Error ? error.message.slice(0, 200) : "unknown",
    });
    return;
  }
  if (!answer) logger.warn("Picture check gave no clear answer; the word list's answer was used");
  const message = REFUSED.get(answer ?? "");
  if (message) throw new UserError(message);
}
