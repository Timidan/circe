import type { CSSProperties } from "react";
import { LocalTime } from "@/components/local-time";
import { now } from "@/lib/db";
import type { Round } from "@/lib/rounds";

// The week as a race: one line per player, their points as the table stood through the week. Everyone starts level at
// the deadline and the lines part as prices move. The empty part on the right is the time still to play.

export type Runner = { id: string; name: string; values: number[]; total: number | null; me?: boolean };

const W = 1000;
const H = 220;
/** Names are written at the end of this many lines at most: the leader, you and whoever is next. */
const NAMED = 4;

export function Race({ round, x, runners, className = "" }: { round: Round; x: number[]; runners: Runner[]; className?: string }) {
  const span = round.ends_at - round.starts_at;
  const final = round.status === "final";
  // Each line ends on the score in the table beside it: live now, or final at the end of the week.
  const end = final ? 1 : Math.min(1, Math.max(0, (now() - round.starts_at) / span));
  const lines = runners
    .filter((r) => r.total != null)
    .map((r) => ({ ...r, pts: [...r.values.map((v, i) => [x[i], v] as const).filter(([t]) => t < end), [end, r.total!] as const] }))
    .sort((a, b) => b.total! - a.total!);
  if (!lines.length) return null;
  const all = lines.flatMap((l) => l.pts.map(([, v]) => v));
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.14;
  const yOf = (v: number) => H - ((v - lo + pad) / (hi - lo + 2 * pad)) * H;
  const start = lines[0].pts[0][1];
  const named = [...new Set([lines[0], ...lines.filter((l) => l.me), ...lines])].slice(0, lines.length <= NAMED + 1 ? lines.length : NAMED);
  // Labels sit at their line's end. Ones that would overlap are moved apart, top to bottom, by a tenth of the height.
  const labels = named
    .map((l) => ({ l, y: (yOf(l.total!) / H) * 100 }))
    .sort((a, b) => a.y - b.y)
    .reduce<{ l: (typeof lines)[number]; y: number }[]>((out, cur) => [...out, { ...cur, y: Math.max(cur.y, (out.at(-1)?.y ?? -100) + 10) }], []);
  const day = (i: number) => <LocalTime t={round.starts_at + (i + 0.5) * (span / 7)} as="weekday" />;
  const today = final ? -1 : Math.min(6, Math.floor(end * 7));
  const tone = (l: (typeof lines)[number], i: number) => (l.me ? "var(--color-volt)" : i === 0 ? "var(--color-chalk)" : "var(--color-edge)");

  return (
    <figure className={`@container ${className}`}>
      {/* The drawing stops short of the right edge, so a name written at the end of a line always has room. */}
      <div className="relative pr-[6.5rem]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-[190px] w-full overflow-visible @lg:h-[260px]"
          role="img"
          aria-label={`Points through week ${round.id}: ${lines.map((l) => `${l.name} ${l.total!.toFixed(1)}`).join(", ")}`}
        >
          {/* Where everyone started: above it a squad has gained on the field, below it lost. */}
          <line x1="0" x2={W} y1={yOf(start)} y2={yOf(start)} stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
          {/* Drawn last to first, so the leader and then your own line sit on top. */}
          {[...lines.map((l, i) => ({ l, i }))]
            .sort((a, b) => Number(a.l.me ?? false) - Number(b.l.me ?? false) || b.i - a.i)
            .map(({ l, i }) => (
              <path
                key={l.id}
                d={l.pts.map(([t, v], k) => `${k ? "L" : "M"}${(t * W).toFixed(1)} ${yOf(v).toFixed(1)}`).join("")}
                pathLength={1}
                className="arc-draw"
                style={{ "--t": "1.1s", "--d": "0.15s" } as CSSProperties}
                fill="none"
                stroke={tone(l, i)}
                strokeWidth={l.me ? 2.5 : i === 0 ? 2 : 1.25}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
        </svg>
        {/* Over the drawing only: its box is the chart's, so a label's place is a share of the chart. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-[6.5rem] left-0">
          {labels.map(({ l, y }) => (
            <span
              key={l.id}
              className={`absolute flex -translate-y-1/2 items-baseline gap-1.5 pl-2 text-[13px] leading-none whitespace-nowrap ${l.me ? "font-semibold text-volt" : l === lines[0] ? "font-semibold text-chalk" : "text-soft"}`}
              style={{ left: `${end * 100}%`, top: `${Math.min(96, Math.max(4, y))}%` }}
            >
              <span className="max-w-[4.25rem] truncate">{l.me ? "You" : l.name}</span>
              <span className="num">{l.total!.toFixed(1)}</span>
            </span>
          ))}
        </div>
      </div>
      <figcaption className="grid grid-cols-7 pt-2 pr-[6.5rem]">
        {Array.from({ length: 7 }, (_, i) => (
          // In a narrow column (a phone card) seven day names share about 200px, so they are set a size down and close.
          <span key={i} className={`mx-auto rounded-[8px] px-0.5 py-1 text-[12px] @lg:px-2 @lg:text-[13px] ${i === today ? "bg-raised font-semibold text-chalk" : "text-soft"}`}>
            {day(i)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
