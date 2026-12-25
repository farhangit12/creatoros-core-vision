/** Saves text the AI wrote as a file, with a last line that says so to people and to programs (EU AI Act, Article 50). */
export const AI_TEXT_NOTE =
  "Written with AI (CreatorOS AI)\nSource type: http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

export function downloadAiText(text: string, name: string, extension: "txt" | "md") {
  const type = extension === "md" ? "text/markdown" : "text/plain";
  // Two spaces keep the line break in Markdown.
  const note = extension === "md" ? AI_TEXT_NOTE.replace("\n", "  \n") : AI_TEXT_NOTE;
  const url = URL.createObjectURL(
    new Blob([`${text}\n\n---\n\n${note}\n`], { type: `${type};charset=utf-8` }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[^a-z0-9-_]+/gi, "-")}.${extension}`;
  link.click();
  URL.revokeObjectURL(url);
}
