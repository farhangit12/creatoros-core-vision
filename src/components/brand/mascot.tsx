import { cn } from "@/lib/utils";

type Mood = "idle" | "thinking" | "done";
export type MascotKind = "scribe" | "lens" | "planner";

/*
 * The CreatorOS trio, one per job: Scribe writes (scripts, chat), Lens makes
 * pictures (images, thumbnails), Planner keeps the calendar. Soft shapes,
 * warm colours from the world tokens. Decorative only (aria-hidden); any state
 * is also given in text by the caller. Use sparingly: hero, sign-in, empty and
 * error states.
 */
const BODY: Record<MascotKind, { d: string; fill: string; face: number }> = {
  scribe: {
    d: "M60 30 C88 30 104 52 104 76 C104 98 86 110 60 110 C34 110 16 98 16 76 C16 52 32 30 60 30 Z",
    fill: "var(--m-rose)",
    face: 0,
  },
  lens: {
    d: "M34 36 H86 C100 36 108 46 108 60 V88 C108 102 98 110 84 110 H36 C22 110 12 102 12 88 V60 C12 46 20 36 34 36 Z",
    fill: "var(--m-amber)",
    face: 0,
  },
  planner: {
    d: "M60 24 C86 24 98 44 98 72 C98 98 84 112 60 112 C36 112 22 98 22 72 C22 44 34 24 60 24 Z",
    fill: "var(--m-plum)",
    face: -2,
  },
};

function Topper({ kind, thinking }: { kind: MascotKind; thinking: boolean }) {
  if (kind === "scribe")
    return (
      <path
        d="M60 4 L64 14 L74 18 L64 22 L60 32 L56 22 L46 18 L56 14 Z"
        style={{ fill: "var(--m-amber)" }}
        className={thinking ? "origin-[60px_18px] animate-pulse" : undefined}
      />
    );
  if (kind === "lens")
    return (
      <>
        <rect x="42" y="24" width="36" height="14" rx="5" style={{ fill: "var(--m-rose)" }} />
        <circle cx="60" cy="31" r="3.6" style={{ fill: "var(--m-ink)", opacity: 0.85 }} />
      </>
    );
  return (
    <>
      <path
        d="M60 24 V6"
        stroke="var(--m-ink)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path d="M60 6 H80 L74 13 L80 20 H60 Z" style={{ fill: "var(--m-amber)" }} />
    </>
  );
}

export function Mascot({
  kind = "scribe",
  mood = "idle",
  className,
}: {
  kind?: MascotKind;
  mood?: Mood;
  className?: string;
}) {
  const body = BODY[kind];
  const dy = body.face;
  const ink = "var(--m-ink)";
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={cn("size-24 overflow-visible", className)}
      data-mood={mood}
      data-kind={kind}
    >
      <Topper kind={kind} thinking={mood === "thinking"} />
      <path d={body.d} style={{ fill: body.fill }} />
      <ellipse cx="38" cy={82 + dy} rx="7" ry="4.5" fill="#fff" opacity="0.45" />
      <ellipse cx="82" cy={82 + dy} rx="7" ry="4.5" fill="#fff" opacity="0.45" />
      {mood === "done" ? (
        <>
          <path
            d={`M40 ${68 + dy} Q46 ${60 + dy} 52 ${68 + dy}`}
            fill="none"
            stroke={ink}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d={`M68 ${68 + dy} Q74 ${60 + dy} 80 ${68 + dy}`}
            fill="none"
            stroke={ink}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <ellipse
            cx={mood === "thinking" ? 49 : 46}
            cy={(mood === "thinking" ? 62 : 66) + dy}
            rx="5"
            ry="6.5"
            fill={ink}
          />
          <ellipse
            cx={mood === "thinking" ? 77 : 74}
            cy={(mood === "thinking" ? 62 : 66) + dy}
            rx="5"
            ry="6.5"
            fill={ink}
          />
        </>
      )}
      <path
        d={`M54 ${85 + dy} Q60 ${90 + dy} 66 ${85 + dy}`}
        fill="none"
        stroke={ink}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
