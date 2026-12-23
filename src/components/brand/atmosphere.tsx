/**
 * Soft background light for the public pages: CSS gradients plus one small
 * inline SVG of thin lines (no images, canvas or WebGL). On weak devices the
 * slow drift is switched off by <html data-lite> (set in lib/theme).
 */
export function Atmosphere() {
  return (
    <div aria-hidden="true" className="atmosphere">
      <svg viewBox="0 0 1000 600" preserveAspectRatio="xMaxYMin slice">
        <defs>
          <linearGradient id="rb1" x1="0" x2="1">
            <stop offset="0" style={{ stopColor: "var(--glow-a)", stopOpacity: 0 }} />
            <stop offset="0.5" style={{ stopColor: "var(--glow-a)" }} />
            <stop offset="1" style={{ stopColor: "var(--glow-b)", stopOpacity: 0 }} />
          </linearGradient>
          <linearGradient id="rb2" x1="0" x2="1">
            <stop offset="0" style={{ stopColor: "var(--glow-c)", stopOpacity: 0 }} />
            <stop offset="0.55" style={{ stopColor: "var(--glow-c)" }} />
            <stop offset="1" style={{ stopColor: "var(--glow-a)", stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <path
          pathLength="1"
          className="ribbon"
          stroke="url(#rb1)"
          strokeWidth="1.4"
          d="M-60 430 C150 290 320 540 520 380 S850 140 1060 250"
        />
        <path
          pathLength="1"
          className="ribbon"
          stroke="url(#rb1)"
          strokeWidth="0.9"
          opacity="0.7"
          d="M-60 470 C170 330 340 570 540 420 S870 190 1060 300"
        />
        <path
          pathLength="1"
          className="ribbon"
          stroke="url(#rb2)"
          strokeWidth="1.1"
          opacity="0.8"
          d="M-60 390 C130 250 310 500 500 340 S830 100 1060 210"
        />
        <path
          pathLength="1"
          className="ribbon"
          stroke="url(#rb2)"
          strokeWidth="0.8"
          opacity="0.55"
          d="M-60 510 C190 380 360 610 560 460 S890 230 1060 340"
        />
      </svg>
    </div>
  );
}
