import { cn } from "@/lib/utils";
import { type Branch, MAX_LEAVES } from "@/lib/memory-tree";

const ROW = 66;
const TOP = 92;
const FAN_WIDTH = 168;
const FAN_HEIGHT = 74;

/** Where leaf `i` of `count` sits in the fan above its branch label, in pixels. */
function leafAt(i: number, count: number) {
  const step = i - (count - 1) / 2;
  return { x: FAN_WIDTH / 2 + step * 25, y: 14 + step * step * 3.2, tilt: 45 + step * 20 };
}

/** Real memories and documents as a tree. Branch thickness follows how much is on it. */
export function MemoryTree({
  branches,
  selected,
  leavingId,
  onSelect,
}: {
  branches: Branch[];
  selected: { branch: string; leafId?: string };
  /** Fades while it is being deleted. */
  leavingId?: string | undefined;
  onSelect: (next: { branch: string; leafId?: string }) => void;
}) {
  const height = TOP + branches.length * ROW + 24;
  return (
    <div className="relative w-full" style={{ height }}>
      <svg
        className="absolute inset-0 size-full text-accent-brand"
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path
          d={`M50 ${height} C 49 ${height * 0.7}, 51 ${height * 0.45}, 50 ${TOP + 24}`}
          strokeWidth="5"
          opacity="0.55"
          vectorEffect="non-scaling-stroke"
        />
        {branches.map((b, i) => {
          const y = TOP + i * ROW;
          const end = i % 2 === 0 ? 27 : 73;
          return (
            <path
              key={b.name}
              d={`M50 ${y + 52} C 50 ${y + 14}, ${(50 + end) / 2} ${y + 6}, ${end} ${y}`}
              strokeWidth={Math.min(5, 1.5 + b.leaves.length * 0.35)}
              opacity={selected.branch === b.name ? 0.95 : 0.45}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      <ul>
        {branches.map((b, i) => {
          const leaves = b.leaves.slice(0, MAX_LEAVES);
          const active = selected.branch === b.name;
          return (
            <li
              key={b.name}
              className="absolute -translate-x-1/2"
              style={{
                left: i % 2 === 0 ? "27%" : "73%",
                top: TOP + i * ROW - FAN_HEIGHT,
                width: FAN_WIDTH,
              }}
            >
              <div className="relative" style={{ height: FAN_HEIGHT - 20 }}>
                <svg
                  className="absolute inset-0 size-full overflow-visible text-accent-brand"
                  fill="none"
                  stroke="currentColor"
                  opacity="0.45"
                  aria-hidden="true"
                >
                  {leaves.map((leaf, n) => {
                    const { x, y } = leafAt(n, leaves.length);
                    return (
                      <path
                        key={leaf.id}
                        d={`M${FAN_WIDTH / 2} ${FAN_HEIGHT - 14} Q ${x} ${y + 26} ${x} ${y}`}
                      />
                    );
                  })}
                </svg>
                {leaves.map((leaf, n) => {
                  const { x, y, tilt } = leafAt(n, leaves.length);
                  return (
                    <button
                      key={leaf.id}
                      type="button"
                      title={leaf.label.slice(0, 120)}
                      aria-label={`${b.name}: ${leaf.label.slice(0, 80)}`}
                      aria-pressed={active && selected.leafId === leaf.id}
                      onClick={() => onSelect({ branch: b.name, leafId: leaf.id })}
                      className={cn(
                        "group absolute grid size-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full outline-none transition-[opacity,scale] duration-300 ease-out focus-visible:shadow-[inset_0_0_0_2px_var(--ring)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-50",
                        leavingId === leaf.id && "scale-50 opacity-0",
                      )}
                      style={{ left: x, top: y }}
                    >
                      <span
                        className={cn(
                          "size-4 rounded-[0_100%_0_100%] bg-linear-to-tl from-accent-brand/60 to-accent-brand transition-[scale] duration-150 group-hover:scale-125 group-aria-pressed:scale-150",
                          leaf.kind === "document" && "h-4 w-3 rounded-[3px]",
                        )}
                        style={leaf.kind === "memory" ? { rotate: `${tilt}deg` } : undefined}
                      />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect({ branch: b.name })}
                className="glass relative mx-auto flex h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-medium text-foreground aria-pressed:shadow-[inset_0_0_0_2px_var(--accent-brand)]"
              >
                {b.name}
                <span className="font-normal text-text-muted">{b.leaves.length}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
