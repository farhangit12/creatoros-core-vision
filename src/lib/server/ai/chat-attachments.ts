import { extractText } from "unpdf";
import { UserError } from "@/lib/errors";
import { isOwnCloudinaryUrl } from "@/lib/server/files-storage";

// Only .txt and .pdf get real content extraction -- both are genuinely
// parseable server-side without a heavyweight/native dependency. Images and
// doc/docx are attached and shown to the user, but their content is
// honestly NOT read by the AI (no vision model is wired for chat, and
// legacy .doc/.docx have no edge-safe extractor here) -- the context block
// says so explicitly instead of silently pretending they were understood.
const MAX_EXTRACTED_CHARS = 6000;
/** The largest document our storage takes. */
const MAX_BYTES = 10 * 1024 * 1024;

export interface ChatAttachmentInput {
  url: string;
  name: string;
  mimeType: string;
}

async function fetchBytes(url: string): Promise<Buffer> {
  // The URL comes from the client: only fetch files hosted on OUR Cloudinary
  // account (SSRF guard), with a timeout and no redirects to elsewhere.
  if (!isOwnCloudinaryUrl(url)) {
    throw new Error("Attachment URL is not an allowed file location.");
  }
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    throw new Error(`Failed to fetch attachment (status ${response.status}).`);
  }
  if (Number(response.headers.get("content-length")) > MAX_BYTES)
    throw new UserError("That file is too large to read.");
  return Buffer.from(await response.arrayBuffer());
}

async function extractOne(attachment: ChatAttachmentInput): Promise<string> {
  try {
    if (attachment.mimeType === "text/plain") {
      const bytes = await fetchBytes(attachment.url);
      const text = bytes.toString("utf-8").slice(0, MAX_EXTRACTED_CHARS);
      return `[Reference document: ${attachment.name}]\n${text}`;
    }

    if (attachment.mimeType === "application/pdf") {
      const bytes = await fetchBytes(attachment.url);
      const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
      const trimmed = text.trim().slice(0, MAX_EXTRACTED_CHARS);
      return trimmed
        ? `[Reference document: ${attachment.name}]\n${trimmed}`
        : `[Reference document: ${attachment.name} -- no extractable text found in this PDF.]`;
    }

    if (attachment.mimeType.startsWith("image/")) {
      return `[Attached image: ${attachment.name} -- image content is not analyzed by the AI, only the filename is known.]`;
    }

    return `[Attached file: ${attachment.name} -- this file type's content isn't read by the AI, only the filename is known.]`;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    return `[Attached file: ${attachment.name} -- couldn't be read (${message}).]`;
  }
}

/** Full plain text of an owned .txt/.pdf file (for indexing). Throws on other types. */
export async function extractPlainText(
  url: string,
  mimeType: string,
  maxChars: number,
): Promise<string> {
  const bytes = await fetchBytes(url);
  if (mimeType === "text/plain") return bytes.toString("utf-8").slice(0, maxChars);
  if (mimeType === "application/pdf") {
    const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
    return text.trim().slice(0, maxChars);
  }
  throw new UserError("Only .txt and .pdf files can be indexed.");
}

/** Builds a context block to prepend to the outgoing user message sent to the AI. */
export async function buildAttachmentContext(attachments: ChatAttachmentInput[]): Promise<string> {
  if (attachments.length === 0) return "";
  const blocks = await Promise.all(attachments.map(extractOne));
  return blocks.join("\n\n");
}
