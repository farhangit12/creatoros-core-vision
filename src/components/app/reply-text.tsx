import { replyParts } from "@/lib/reply-text";

export function ReplyText({ text }: { text: string }) {
  return replyParts(text).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}
