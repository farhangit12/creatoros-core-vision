import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Minus, Pause, Plus, Rotate3d, Scan } from "lucide-react";
import { type MemoryMap as MapData, project, turnTo, type View } from "@/lib/memory-map";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export type Picked = { branch: string; leafId?: string };

/** One soft colour per topic. The label always names it too. */
// eslint-disable-next-line react-refresh/only-export-components
export const TOPIC_COLORS: Record<string, string> = {
  Voice: "#ffb8a1",
  Goals: "#ffd27a",
  Audience: "#a9bcff",
  Content: "#d3b2ff",
  Preferences: "#93e0c8",
  Other: "#dfe5f5",
  Documents: "#8bd3f7",
};
const START: View = { yaw: -0.5, tilt: 0.36, zoom: 1, x: 0, y: 0, z: 0 };
/** A narrow screen has height to spare, so it looks from higher up. */
const startTilt = () => (window.innerWidth < 640 ? 1.15 : START.tilt);
const TILT = { min: -90, max: 90 };
const NOTE_LIGHT = "#a9c4ff";
/** Faint far stars behind the web. Sky only: they stand for nothing and can't be pointed at. */
const SKY = Array.from({ length: 150 }, (_, i) => ({
  x: (i * 0.754877) % 1,
  y: (i * 0.56984) % 1,
  size: i % 9 ? 1 : 1.6,
}));
const ZOOM = { min: 0.6, max: 5 };
const RAD = Math.PI / 180;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** A soft round light, drawn once per colour and then stamped: far cheaper than a blur per dot. */
function glow(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.24, "#f1f6ff");
  g.addColorStop(0.32, `${color}99`);
  g.addColorStop(0.55, `${color}2e`);
  g.addColorStop(1, `${color}00`);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return canvas;
}

/**
 * The notes as a web of lights in space: every topic is a bright hub with a line to each of its
 * notes, and notes that share words are joined. Turn, tilt and zoom it. Plain 2D canvas and
 * a few lines of projection; it redraws only when something moved. The canvas is
 * for eyes and pointers: every topic is also a real button, and the list view
 * holds everything.
 */
export function MemoryMap({
  map,
  picked,
  query,
  covered,
  onPick,
}: {
  map: MapData;
  picked: Picked | null;
  /** Notes containing this stay lit, the rest dim. */
  query: string;
  /** Pixels hidden behind the open card, so the map centres in what is left. */
  covered: { right: number; bottom: number };
  onPick: (next: Picked | null) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const youRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [dial, setDial] = useState({ tilt: Math.round(START.tilt / RAD), zoom: 100 });

  const view = useRef<View>({ ...START });
  const shift = useRef({ right: 0, bottom: 0 });
  const motion = useRef<{ stop: () => void; goal: View | null }>({ stop: () => {}, goal: null });
  const spots = useRef<{ x: number; y: number; near: number }[]>([]);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);

  const lit = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q)
      return new Set(map.dots.flatMap((d, i) => (d.label.toLowerCase().includes(q) ? [i] : [])));
    if (!picked) return null;
    const topic = map.hubs.findIndex((h) => h.name === picked.branch);
    const on = new Set(
      map.dots.flatMap((d, i) =>
        d.topic === topic && (!picked.leafId || d.id === picked.leafId) ? [i] : [],
      ),
    );
    if (picked.leafId)
      for (const [a, b] of map.links) {
        if (map.dots[a]!.id === picked.leafId) on.add(b);
        if (map.dots[b]!.id === picked.leafId) on.add(a);
      }
    return on;
  }, [map, picked, query]);

  const draw = useRef(() => {});
  useEffect(() => {
    const canvas = canvasRef.current!;
    const box = boxRef.current!;
    const c = canvas.getContext("2d")!;
    const lights = map.hubs.map((h) => glow(TOPIC_COLORS[h.name] ?? "#dfe5f5"));
    const noteLight = glow(NOTE_LIGHT);
    const chosen = picked?.leafId;

    draw.current = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      const sharp = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
        canvas.width = Math.round(w * sharp);
        canvas.height = Math.round(h * sharp);
      }
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      c.clearRect(0, 0, w, h);
      // The page's own header lies over the top of the map.
      const topEdge = w < 640 ? 132 : 76;
      const freeW = w - shift.current.right;
      const freeH = h - shift.current.bottom;
      // The web may run past the sides, so it fills the space instead of floating in it.
      const size = Math.min(freeW * (w < 640 ? 0.66 : 0.5), (freeH - topEdge) * 0.68);
      const mid = { x: freeW / 2, y: freeH / 2 };
      const v = view.current;
      const at = (x: number, y: number, z: number) => {
        const p = project(x, y, z, v);
        return { x: mid.x + p.x * size, y: mid.y + p.y * size, near: clamp(p.near, 0.6, 2) };
      };
      type Spot = { x: number; y: number };
      // Long lines bend a little towards the middle of the web, like threads.
      const middle = at(0, 0, 0);
      const thread = (path: Path2D, s: Spot, e: Spot) => {
        const mx = (s.x + e.x) / 2;
        const my = (s.y + e.y) / 2;
        const long = Math.hypot(e.x - s.x, e.y - s.y);
        const pull = Math.min(0.14, (long * 0.12) / (Math.hypot(middle.x - mx, middle.y - my) + 1));
        path.moveTo(s.x, s.y);
        path.quadraticCurveTo(mx + (middle.x - mx) * pull, my + (middle.y - my) * pull, e.x, e.y);
      };

      c.fillStyle = "rgb(190 208 255 / 0.32)";
      for (const star of SKY) {
        const x = (((star.x - v.yaw * 0.03) % 1) + 1) % 1;
        c.fillRect(x * w, star.y * h, star.size, star.size);
      }

      spots.current = map.dots.map((d) => at(d.x, d.y, d.z));
      const centres = map.hubs.map((hub) => at(hub.x, hub.y, hub.z));
      const quiet = new Path2D();
      const strong = new Path2D();
      for (const [i, p] of centres.entries())
        thread(picked?.branch === map.hubs[i]!.name ? strong : quiet, middle, p);
      // A line from each topic to everything in it. The parts of a file hang on their file.
      const fileSpot = new Map<string, Spot>();
      map.dots.forEach((d, i) => {
        const s = spots.current[i]!;
        if (d.kind === "document") fileSpot.set(d.id, s);
        if (d.kind === "part") thread(quiet, fileSpot.get(d.id)!, s);
        else thread(i === hover || (lit?.has(i) && !chosen) ? strong : quiet, centres[d.topic]!, s);
      });
      // Past several hundred, more faint links only cost time; a chosen note shows all of its own.
      const skip = Math.ceil(map.links.length / 900);
      for (const [n, [a, b]] of map.links.entries()) {
        const on =
          a === hover ||
          b === hover ||
          (chosen && (map.dots[a]!.id === chosen || map.dots[b]!.id === chosen));
        if (!on && n % skip) continue;
        thread(on ? strong : quiet, spots.current[a]!, spots.current[b]!);
      }
      c.globalCompositeOperation = "lighter";
      c.lineWidth = 0.9;
      const crowd = clamp(110 / Math.sqrt(map.links.length + map.dots.length + 1), 4, 12) / 12;
      c.strokeStyle = `rgb(176 200 255 / ${(lit ? 0.2 : 0.62) * crowd})`;
      c.stroke(quiet);
      c.strokeStyle = "rgb(222 232 255 / 0.62)";
      c.lineWidth = 1.1;
      c.stroke(strong);

      // The lights. Near ones are bigger; the more links, the brighter a note stands out.
      const scale = clamp(size / 420, 0.62, 1.15) * Math.sqrt(v.zoom);
      const roomy = clamp(9 / Math.sqrt(map.dots.length + 12), 0.45, 1.25);
      map.dots.forEach((d, i) => {
        const s = spots.current[i]!;
        const main = d.kind === "part" ? 0.42 : 0.85 + Math.min(d.links, 10) * 0.08;
        const focus = i === hover || (chosen === d.id && d.kind !== "part");
        const r = 19 * scale * roomy * main * s.near * (focus ? 1.5 : 1);
        c.globalAlpha =
          lit && !lit.has(i) && !focus ? 0.2 : d.kind === "part" ? 0.7 : clamp(s.near, 0.75, 1);
        c.drawImage(noteLight, s.x - r, s.y - r, r * 2, r * 2);
        if (focus) {
          c.beginPath();
          c.arc(s.x, s.y, r * 0.55, 0, Math.PI * 2);
          c.strokeStyle = "#fff";
          c.stroke();
        }
      });
      centres.forEach((s, i) => {
        const hub = map.hubs[i]!;
        const r = (34 + Math.min(Math.sqrt(hub.count) * 5, 30)) * scale * s.near;
        c.globalAlpha = picked && picked.branch !== hub.name ? 0.35 : 1;
        c.drawImage(lights[i]!, s.x - r, s.y - r, r * 2, r * 2);
      });
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";

      // Topic names sit under their lights and step aside when two would touch.
      const taken: { x: number; y: number; w: number }[] = [];
      const move = (el: HTMLElement, x: number, y: number) => {
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      };
      map.hubs
        .map((hub, i) => ({ el: labelRefs.current[i], p: centres[i]! }))
        .sort((a, b) => a.p.y - b.p.y)
        .forEach(({ el, p }) => {
          if (!el) return;
          const wide = el.offsetWidth;
          const tall = el.offsetHeight + 5;
          const x = clamp(p.x - wide / 2, 8, Math.max(8, freeW - wide - 8));
          let y = p.y + 14 * scale * p.near;
          for (const t of taken)
            if (Math.abs(t.y - y) < tall && x < t.x + t.w && t.x < x + wide) y = t.y + tall;
          taken.push({ x, y, w: wide });
          const away = p.x < -40 || p.x > freeW + 40 || y < topEdge || y > freeH - 30;
          el.style.visibility = away ? "hidden" : "visible";
          move(el, x, y);
        });
      if (youRef.current) move(youRef.current, middle.x - 22, middle.y - 22);
      if (tipRef.current && hover !== null) {
        const s = spots.current[hover]!;
        const wide = tipRef.current.offsetWidth;
        const above = s.y > 110;
        move(
          tipRef.current,
          clamp(s.x - wide / 2, 8, Math.max(8, w - wide - 8)),
          above ? s.y - tipRef.current.offsetHeight - 14 : s.y + 16,
        );
      }
    };
    draw.current();
    const watch = new ResizeObserver(() => draw.current());
    watch.observe(box);
    return () => watch.disconnect();
  }, [map, picked, lit, hover]);

  const showDial = () => {
    const next = {
      tilt: Math.round(view.current.tilt / RAD),
      zoom: Math.round(view.current.zoom * 100),
    };
    setDial((now) => (now.tilt === next.tilt && now.zoom === next.zoom ? now : next));
  };

  /** Glides there, or jumps when the person prefers less motion. */
  const goTo = useRef((next: Partial<View>, room?: { right: number; bottom: number }) => {
    // A second request while gliding adds to the first instead of cancelling it.
    const goal = { ...(motion.current.goal ?? view.current), ...next };
    motion.current.stop();
    motion.current.goal = goal;
    const from = { ...view.current };
    const gap = { ...shift.current };
    const space = room ?? gap;
    const time = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320;
    const begin = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = time ? clamp((now - begin) / time, 0, 1) : 1;
      const e = 1 - (1 - t) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * e;
      view.current = {
        yaw: mix(from.yaw, goal.yaw),
        tilt: mix(from.tilt, goal.tilt),
        zoom: mix(from.zoom, goal.zoom),
        x: mix(from.x, goal.x),
        y: mix(from.y, goal.y),
        z: mix(from.z, goal.z),
      };
      shift.current = {
        right: mix(gap.right, space.right),
        bottom: mix(gap.bottom, space.bottom),
      };
      draw.current();
      if (t < 1) frame = requestAnimationFrame(step);
      else {
        motion.current.goal = null;
        showDial();
      }
    };
    frame = requestAnimationFrame(step);
    motion.current.stop = () => {
      cancelAnimationFrame(frame);
      motion.current.goal = null;
    };
  });

  // The chosen topic turns to the front; choosing nothing shows everything again.
  const entered = useRef(false);
  const branch = picked?.branch;
  const { right, bottom } = covered;
  useEffect(() => {
    if (!entered.current) {
      entered.current = true;
      view.current.tilt = startTilt();
      draw.current();
      showDial();
      const calm =
        document.documentElement.hasAttribute("data-lite") ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // It turns slowly until touched, so its depth shows. Never on weak devices.
      if (!calm) setSpinning(true);
      return;
    }
    if (branch) setSpinning(false);
    const hub = map.hubs.find((h) => h.name === branch);
    goTo.current(
      hub
        ? {
            yaw: turnTo(hub, view.current.yaw),
            x: hub.x * 0.8,
            y: hub.y * 0.8,
            z: hub.z * 0.8,
            zoom: 1.6,
          }
        : { x: 0, y: 0, z: 0, zoom: 1 },
      { right, bottom },
    );
  }, [branch, map, right, bottom]);
  useEffect(() => () => motion.current.stop(), []);

  useEffect(() => {
    if (!spinning) return;
    motion.current.stop();
    let last = performance.now();
    let frame = requestAnimationFrame(function turn(now) {
      view.current.yaw += Math.min(now - last, 50) * 0.00007;
      last = now;
      draw.current();
      frame = requestAnimationFrame(turn);
    });
    return () => cancelAnimationFrame(frame);
  }, [spinning]);

  // React listens to the wheel passively, which can't stop the page from scrolling as well.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      motion.current.stop();
      view.current.zoom = clamp(
        view.current.zoom * Math.exp(-clamp(event.deltaY, -80, 80) * 0.003),
        ZOOM.min,
        ZOOM.max,
      );
      draw.current();
      showDial();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const nearest = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let found: number | null = null;
    let reach = event.pointerType === "mouse" ? 14 : 24;
    spots.current.forEach((s, i) => {
      const far = Math.hypot(s.x - x, s.y - y);
      if (far < reach) {
        reach = far;
        found = i;
      }
    });
    return found;
  };
  const onMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const held = pointers.current.get(event.pointerId);
    if (!held) {
      if (event.pointerType === "mouse") setHover(nearest(event));
      return;
    }
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    const v = view.current;
    travelled.current += Math.abs(dx) + Math.abs(dy);
    if (other) {
      const before = Math.hypot(held.x - other.x, held.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      v.zoom = clamp(v.zoom * (after / Math.max(before, 1)), ZOOM.min, ZOOM.max);
    } else if (event.shiftKey) {
      const box = event.currentTarget;
      const size = Math.min(box.clientWidth, box.clientHeight) * 0.45 * v.zoom;
      const across = dx / size;
      const away = dy / size / Math.max(Math.abs(Math.sin(v.tilt)), 0.3);
      v.x = clamp(v.x - across * Math.cos(v.yaw) - away * Math.sin(v.yaw), -1, 1);
      v.y = clamp(v.y + across * Math.sin(v.yaw) - away * Math.cos(v.yaw), -1, 1);
    } else if (travelled.current > 5) {
      v.yaw -= dx * 0.006;
      v.tilt = clamp(v.tilt + dy * 0.005, TILT.min * RAD, TILT.max * RAD);
    }
    held.x = event.clientX;
    held.y = event.clientY;
    draw.current();
    showDial();
  };
  const onUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const held = pointers.current.delete(event.pointerId);
    if (!held || pointers.current.size || travelled.current > 5) return;
    const found = nearest(event);
    const dot = found === null ? null : map.dots[found]!;
    onPick(dot ? { branch: map.hubs[dot.topic]!.name, leafId: dot.id } : null);
  };

  const step = (by: number) => {
    const now = map.hubs.findIndex((h) => h.name === branch);
    const next = now < 0 ? (by > 0 ? 0 : map.hubs.length - 1) : now + by;
    const hub = map.hubs[(next + map.hubs.length) % map.hubs.length];
    if (hub) onPick({ branch: hub.name });
  };
  const zoomBy = (by: number) =>
    goTo.current({ zoom: clamp(view.current.zoom * by, ZOOM.min, ZOOM.max) });
  const reset = () => {
    setSpinning(false);
    onPick(null);
    goTo.current({ ...START, tilt: startTilt(), yaw: turnTo({ x: 1, y: 0 }, view.current.yaw) });
  };
  const seen = hover === null ? null : map.dots[hover];

  return (
    <div ref={boxRef} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          if (pointers.current.size === 0) travelled.current = 0;
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          motion.current.stop();
          setSpinning(false);
          setHover(null);
        }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        onPointerLeave={() => setHover(null)}
      />
      <button
        ref={youRef}
        type="button"
        onClick={reset}
        aria-label="You: show everything"
        className="absolute left-0 top-0 grid size-11 cursor-pointer place-items-center rounded-full border border-white/45 bg-[#141c33]/90 text-[12px] font-medium text-white transition-colors duration-150 hover:bg-[#25315a]"
      >
        You
      </button>
      <ul>
        {map.hubs.map((hub, i) => (
          <li key={hub.name}>
            <button
              ref={(el) => {
                labelRefs.current[i] = el;
              }}
              type="button"
              aria-pressed={branch === hub.name}
              onClick={() => onPick({ branch: hub.name })}
              className="absolute left-0 top-0 flex h-8 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full bg-[#0a1124]/80 px-3 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#25315a] aria-pressed:bg-[#2c3a69] max-sm:h-7 max-sm:px-2.5 max-sm:text-[12px]"
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ background: TOPIC_COLORS[hub.name] }}
              />
              {hub.name}
              <span className="font-normal text-white/75">{hub.count}</span>
            </button>
          </li>
        ))}
      </ul>
      {seen ? (
        <div
          ref={tipRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 line-clamp-3 max-w-[260px] rounded-2xl border border-white/20 bg-[#0d1426] px-3 py-2 text-[13px] leading-snug text-white"
        >
          {seen.kind === "part" ? `Part of ${seen.label}` : seen.label}
        </div>
      ) : null}

      <div
        role="group"
        aria-label="Map controls"
        className={cn(
          "glass absolute bottom-3 left-3 flex items-center gap-1 rounded-full p-1 text-[13px] text-foreground lg:bottom-4 lg:left-4",
          picked && "max-lg:hidden",
        )}
      >
        <Control label="Previous topic" onClick={() => step(-1)}>
          <ChevronLeft />
        </Control>
        <Control label="Next topic" onClick={() => step(1)}>
          <ChevronRight />
        </Control>
        <Control
          label={spinning ? "Stop turning" : "Turn slowly"}
          onClick={() => setSpinning(!spinning)}
        >
          {spinning ? <Pause /> : <Rotate3d />}
        </Control>
        <label className="hidden items-center gap-2 px-2 sm:flex">
          <span>Tilt</span>
          <Slider
            min={TILT.min}
            max={TILT.max}
            value={[dial.tilt]}
            aria-valuetext={`${dial.tilt} degrees`}
            onValueChange={([degrees = dial.tilt]) => {
              motion.current.stop();
              view.current.tilt = degrees * RAD;
              draw.current();
              showDial();
            }}
            className="w-24"
          />
        </label>
        <Control label="Zoom out" onClick={() => zoomBy(1 / 1.35)}>
          <Minus />
        </Control>
        <span className="hidden w-11 text-center tabular-nums sm:block">{dial.zoom}%</span>
        <Control label="Zoom in" onClick={() => zoomBy(1.35)}>
          <Plus />
        </Control>
        <Control label="Reset the view" onClick={reset}>
          <Scan />
        </Control>
      </div>
    </div>
  );
}

function Control({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-150 hover:bg-surface-3 pointer-coarse:size-11 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}
