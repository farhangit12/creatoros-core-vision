import { platforms, tones, type PlatformId } from "@/lib/creator-data";

/** What a typed command already says about the work, so the studio opens set up for it. */
export type Brief = {
  topic: string;
  platform?: PlatformId;
  tone?: string;
  /** Seconds. */
  length?: number;
};

const PLATFORM_WORDS: readonly [RegExp, PlatformId][] = [
  [/\b(youtube|yt)\b/i, "youtube"],
  [/\b(instagram|insta|reels?)\b/i, "instagram"],
  [/\b(tiktoks?|tik tok)\b/i, "tiktok"],
  [/\blinkedin\b/i, "linkedin"],
  [/\b(twitter|tweets?)\b/i, "x"],
];
const LENGTH = /\b(\d{1,3})\s*-?\s*(seconds?|secs?|s|minutes?|mins?|m)\b/i;

/**
 * Splits "write a 60s instagram script about budget cameras in a friendly tone"
 * into the command ("write a script") and the brief. Runs on the device, costs
 * nothing, and guesses nothing: a detail that isn't in the words stays unset.
 */
export function readBrief(typed: string): { command: string; brief: Brief | null } {
  // Everything up to "about" is the command, everything after is the topic.
  const [, before, after] = /^(.*?)\babout\b\s+(.+)$/i.exec(typed.trim()) ?? [];
  if (before === undefined || after === undefined) return { command: typed, brief: null };

  let command = before;
  let topic = after;
  const brief: Brief = { topic: "" };

  const tone = tones.find((t) =>
    t
      .toLowerCase()
      .split(/ & /)
      .some((word) => new RegExp(`\\b${word}\\b`, "i").test(command) || toneTail(word).test(topic)),
  );
  if (tone) {
    brief.tone = tone;
    for (const word of tone.toLowerCase().split(/ & /)) {
      command = command.replace(new RegExp(`\\b${word}\\b`, "i"), " ");
      topic = topic.replace(toneTail(word), "");
    }
  }
  const platform = PLATFORM_WORDS.find(([re]) => re.test(command));
  const tail = PLATFORM_WORDS.find(([re]) =>
    new RegExp(`\\b(?:for|on)\\s+(?:${re.source})\\s*$`, "i").test(topic),
  );
  const found = platform ?? tail;
  if (found) {
    brief.platform = found[1];
    command = command.replace(found[0], " ");
    if (tail)
      topic = topic.replace(new RegExp(`\\s*\\b(?:for|on)\\s+(?:${tail[0].source})\\s*$`, "i"), "");
  }
  const length = LENGTH.exec(command);
  if (length) {
    brief.length = Number(length[1]) * (/^m/i.test(length[2] ?? "") ? 60 : 1);
    command = command.replace(LENGTH, " ");
  }
  brief.topic = topic.trim().slice(0, 300);
  return brief.topic ? { command, brief } : { command: typed, brief: null };
}

const toneTail = (word: string) =>
  new RegExp(
    `,?\\s+in an?\\s+${word}(?:\\s+(?:and|&)\\s+\\w+)?\\s+(?:tone|voice|way|style)\\s*$`,
    "i",
  );

/** The offered duration ("8–12 min", "Under 60s", "15s") closest to `seconds`. */
export function nearestDuration(options: readonly string[], seconds: number): string | undefined {
  const middle = (label: string) => {
    const numbers = (label.match(/\d+/g) ?? []).map(Number);
    const mean = numbers.reduce((a, b) => a + b, 0) / Math.max(numbers.length, 1);
    return mean * (/min/.test(label) ? 60 : 1);
  };
  return options.reduce<string | undefined>(
    (best, o) =>
      best === undefined || Math.abs(middle(o) - seconds) < Math.abs(middle(best) - seconds)
        ? o
        : best,
    undefined,
  );
}

/** "YouTube · 10 min · Friendly", for the suggestion row. */
export function briefSummary(brief: Brief): string {
  const { platform, length, tone } = brief;
  return [
    platforms.find((p) => p.id === platform)?.label,
    length === undefined
      ? undefined
      : length < 120
        ? `${length}s`
        : `${Math.round(length / 60)} min`,
    tone,
  ]
    .filter(Boolean)
    .join(" · ");
}
