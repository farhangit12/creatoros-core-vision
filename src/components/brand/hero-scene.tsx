/*
 * Landing hero picture: an original illustrated scene drawn as one inline SVG
 * (no image download, no canvas/WebGL). Silky bands of light sweep up from a
 * hillside. Colours come from the world tokens, so
 * it follows the light (Daybreak) and dark (Nightfall) themes. Decorative only.
 * The bands draw in once on load (the page's one authored motion moment);
 * reduced motion and low-power devices show it static.
 */
const BANDS = Array.from({ length: 30 }, (_, i) => {
  const a = i * 6;
  const b = i * 11;
  return {
    d: `M-100 ${470 + a * 0.6} C 300 ${300 + a} 560 ${610 + a * 0.5} 900 ${430 + b * 0.5} S 1400 ${40 + b} 1700 ${80 + b * 1.2}`,
    g: i % 2 ? "hs-b" : "hs-a",
    o: 0.32 + (i % 5) * 0.1,
    w: i % 7 === 0 ? 2.4 : 1.3,
  };
});

const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [980, 60, 1.6],
  [1120, 130, 1.2],
  [1290, 40, 1.8],
  [1450, 110, 1.3],
  [1560, 60, 1.6],
  [1040, 220, 1.1],
  [1380, 200, 1.5],
  [1500, 250, 1.2],
  [900, 150, 1.2],
  [1230, 90, 1],
  [1330, 300, 1.4],
  [1560, 340, 1.1],
  [1010, 330, 1.2],
  [1180, 260, 1],
];

export function HeroScene() {
  return (
    <svg
      viewBox="0 0 1600 700"
      preserveAspectRatio="xMaxYMin slice"
      aria-hidden="true"
      className="hero-scene"
    >
      <defs>
        <linearGradient id="hs-a" gradientUnits="userSpaceOnUse" x1="0" x2="1600" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--glow-c)", stopOpacity: 0 }} />
          <stop offset="0.3" style={{ stopColor: "var(--glow-b)" }} />
          <stop offset="0.65" style={{ stopColor: "var(--glow-a)" }} />
          <stop offset="1" style={{ stopColor: "var(--m-plum)" }} />
        </linearGradient>
        <linearGradient id="hs-b" gradientUnits="userSpaceOnUse" x1="0" x2="1600" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--glow-b)", stopOpacity: 0 }} />
          <stop offset="0.4" style={{ stopColor: "var(--m-rose)" }} />
          <stop offset="0.75" style={{ stopColor: "var(--m-plum)" }} />
          <stop offset="1" style={{ stopColor: "var(--glow-c)" }} />
        </linearGradient>
        <linearGradient id="hs-hill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--scene-ground)" }} />
          <stop offset="0.55" style={{ stopColor: "var(--scene-ground)", stopOpacity: 0.85 }} />
          <stop offset="1" style={{ stopColor: "var(--scene-ground)", stopOpacity: 0 }} />
        </linearGradient>
        <radialGradient id="hs-cloud">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className="light-only">
        <ellipse cx="1080" cy="150" rx="190" ry="40" fill="url(#hs-cloud)" />
        <ellipse cx="1420" cy="90" rx="150" ry="30" fill="url(#hs-cloud)" />
        <ellipse cx="1300" cy="300" rx="200" ry="34" fill="url(#hs-cloud)" opacity="0.7" />
      </g>
      <g className="dark-only" fill="var(--foreground)">
        {STARS.map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            className="twinkle"
            opacity={0.35 + (i % 4) * 0.12}
            style={i % 3 === 0 ? { fill: "var(--glow-b)" } : undefined}
          />
        ))}
      </g>

      <g fill="none" strokeLinecap="round" transform="translate(0 -40)">
        {BANDS.map((b, i) => (
          <path
            key={i}
            pathLength="1"
            className="ribbon"
            d={b.d}
            stroke={`url(#${b.g})`}
            strokeWidth={b.w}
            opacity={b.o}
            style={{ animationDelay: `${0.15 + i * 0.045}s` }}
          />
        ))}
      </g>

      {/* hillside */}
      <g transform="translate(0 -110)">
        <path
          d="M560 820 C 800 700 1020 640 1230 646 S 1500 600 1700 640 V820 Z"
          fill="url(#hs-hill)"
        />
        <path
          d="M560 820 C 800 700 1020 640 1230 646 S 1500 600 1700 640"
          fill="none"
          style={{ stroke: "var(--glow-b)" }}
          strokeWidth="1.2"
          opacity="0.45"
        />
      </g>
    </svg>
  );
}
