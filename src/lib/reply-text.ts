/**
 * Splits an AI reply for display: odd entries are bold, even ones are plain.
 * Headings become bold lines and star bullets become dots.
 */
export function replyParts(text: string): string[] {
  return (
    text
      .replace(
        /^#{1,6} +(.+)$/gm,
        (_, heading: string) => `**${heading.replaceAll("**", "").trim()}**`,
      )
      .replace(/^( *)\* +/gm, "$1• ")
      // `\B` leaves sums like 2**3 alone; `$` covers bold text that is still being streamed.
      .split(/\B\*\*(\S(?:.*?\S)??)(?:\*\*|\s*$)/)
  );
}
