import type { CSSProperties, ReactNode } from "react";
import { Countdown } from "@/components/countdown";
import { Flash } from "@/components/flash";
import { Icon } from "@/components/icons";
import { LocalTime } from "@/components/local-time";
import { Change, Coin, Count, MovePill, SolanaMark, Spark } from "@/components/ui";
import { now } from "@/lib/db";
import { pricePaths, weekMoves, type Points, type Round, type RoundAsset, type Squad } from "@/lib/rounds";
import { SLOTS, change, squadScore, type Rules } from "@/lib/scoring";
import { explorerUrl } from "@/lib/seal";
import { ordinal, percent, short, timeLeft, usd } from "@/lib/time";

/** "Week 2, live, 3 days left" or "Week 1, final". */
export const weekLine = (r: Round) =>
  r.status === "final" ? `Week ${r.id}, final` : r.status === "live" ? `Week ${r.id}, live, ${timeLeft(r.ends_at)}` : `Week ${r.id}, open for picks`;

/** The week's state as a word, in violet while it is being played. */
export function WeekState({ round, named = true }: { round: Round; named?: boolean }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-[15px]">
      {named && <span className="font-semibold text-chalk">Week {round.id}</span>}
      {round.status === "live" ? (
        <>
          <span className="font-semibold text-volt">Live</span>
          <span className="text-soft">
            Scoring ends in <Countdown until={round.ends_at} from={now()} />
          </span>
        </>
      ) : (
        <span className="text-soft">{round.status === "final" ? "Final" : "Open for picks"}</span>
      )}
    </p>
  );
}

/**
 * One of the round's two seals as a transaction on Solana, as a row: the entries, fixed at the deadline, or the
 * results, fixed when the week is final. The signature, its state, and a link to the explorer.
 */
export function SealChip({ round, kind = "entries" }: { round: Round; kind?: "entries" | "results" }) {
  const root = kind === "entries" ? round.seal_root : round.results_root;
  const tx = kind === "entries" ? round.seal_tx : round.results_tx;
  if (round.status === "open" || !root) return null;
  const what = kind === "entries" ? "Entries" : "Results";
  const body = (
    <>
      <SolanaMark size={18} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{tx ? `${what} sealed on Solana` : `${what} fingerprinted`}</span>
        <span className="mono block truncate text-[13px] text-soft">{tx ? `tx ${short(tx, 8, 6)}` : `root ${short(root, 8, 6)}`}</span>
      </span>
      <span className={`text-[14px] font-semibold ${tx ? "text-up" : "text-soft"}`}>{tx ? "Confirmed" : "Sending"}</span>
      {tx && <Icon name="external" size={18} className="text-soft" />}
    </>
  );
  const cls = "flex min-h-16 items-center gap-3 border-t border-line";
  return tx ? (
    <a href={explorerUrl(tx)} target="_blank" rel="noreferrer" className={`${cls} lift -mx-4 px-4`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const W = 1000;
const H = 200;

/**
 * The week as one line: the average move of the five picks since the deadline. It is drawn against the whole week,
 * so the empty part on the right is the time still to play; under it, the days, with today marked.
 */
function WeekChart({ round, lock }: { round: Round; lock: Map<string, number> }) {
  const span = round.ends_at - round.starts_at;
  const series = weekMoves(round, lock);
  const ys = [0, ...series.map((p) => p.y)];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = (hi - lo || 1) * 0.12;
  const yOf = (v: number) => H - ((v - lo + pad) / (hi - lo + 2 * pad)) * H;
  const line = series.map((p, i) => `${i ? "L" : "M"}${(p.x * W).toFixed(1)} ${yOf(p.y).toFixed(1)}`).join("");
  // Each day of the week named at its middle, in the reader's own time zone.
  const day = (i: number) => <LocalTime t={round.starts_at + (i + 0.5) * (span / 7)} as="weekday" />;
  const today = round.status === "final" ? -1 : Math.min(6, Math.floor(((now() - round.starts_at) / span) * 7));
  return (
    // Out to the page's edge on a phone, to the panel's edge inside a panel.
    <figure className="-mx-4 mt-5 in-[.card]:-mx-5">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[190px] w-full @lg:h-[280px]" role="img" aria-label="Average move of the five picks through the week">
        {/* Where the week started: above it the five are up on average, below it down. */}
        <line x1="0" x2={W} y1={yOf(0)} y2={yOf(0)} stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
        {line && (
          <path
            d={line}
            pathLength={1}
            className="arc-draw"
            style={{ "--t": "1.1s", "--d": "0.15s" } as CSSProperties}
            fill="none"
            stroke="var(--color-volt)"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <figcaption className="grid grid-cols-7 px-2 pt-2">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={`mx-auto rounded-[8px] px-2 py-1 text-[13px] ${i === today ? "bg-raised font-semibold text-chalk" : "text-soft"}`}>
            {day(i)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

type Props = {
  round: Round; squad: Squad; points: Points; assets: RoundAsset[]; place: number; of: number; rules?: Rules; who?: string;
  /** Shown under the points, before the chart: the home page puts the player's rivals here. */
  under?: ReactNode;
  /** The seal rows under the five. The week page leaves them out: it has its own section for both seals. */
  seals?: boolean;
  /** What the player's linked wallet holds, for their own view only: never pass it on a page others can open. */
  held?: Set<string> | null;
};

/** One player's week: their points, their place, the week as a chart, and each pick with where it stands in its list. */
export function Result({ round, squad, points, assets, place, of, rules, who, under, seals = true, held }: Props) {
  const scored = squadScore(squad, points, rules);
  const final = round.status === "final";
  const paths = pricePaths(round.id, round.starts_at);
  const moveOf = (x: RoundAsset) => change(x.price_lock, final ? x.price_final : (x.price_now ?? x.price_lock));
  const rows = SLOTS.filter((slot) => squad.picks[slot]).map((slot) => {
    const key = squad.picks[slot]!;
    const inList = Object.values(points[slot] ?? {});
    const mine = points[slot]?.[key];
    const part = scored.parts[slot];
    const a = assets.find((x) => x.slot === slot && x.key === key);
    const end = a ? (final ? a.price_final : (a.price_now ?? a.price_lock)) : null;
    const moved = a ? change(a.price_lock, end) : null;
    // What teaches the scoring: points come from rank in the list, so set the pick against the list's best and middle.
    const list = assets.filter((x) => x.slot === slot);
    const best = Math.max(...inList);
    const top = list.find((x) => points[slot]?.[x.key] === best);
    const topMove = top ? moveOf(top) : null;
    const sorted = list.map(moveOf).filter((m): m is number => m != null).sort((p, q) => p - q);
    const middle = sorted.length ? (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2 : null;
    const context = topMove == null || middle == null ? null
      : `${mine === best ? "Best in its list" : `Best: ${top!.name} ${percent(topMove * 100)}`} · middle: ${percent(middle * 100)}`;
    return {
      context,
      slot, key, name: a?.name ?? key, symbol: a?.symbol ?? "", image: a?.image ?? null, path: paths.get(key) ?? null, lock: a?.price_lock ?? null, end,
      moved: moved == null ? null : moved * 100,
      at: mine == null ? null : 1 + inList.filter((p) => p > mine).length, size: inList.length,
      scored: +(part.points * part.times + part.bonus).toFixed(1), times: part.times, captain: scored.captain === slot,
    };
  });
  const moves = rows.filter((r) => r.moved != null).map((r) => r.moved!);
  const average = moves.length ? moves.reduce((s, m) => s + m, 0) / moves.length : null;
  const lock = new Map(rows.filter((r) => r.lock).map((r) => [r.key, r.lock!]));
  const owned = held ? rows.filter((r) => held.has(r.key)).length : null;

  return (
    // Sized by its column, not the screen: the same week reads as a phone card in a side column and spreads out in a wide one.
    <div className="@container">
      {/* In a wide column the chart and the five sit side by side, so neither is stretched across the screen. */}
      <div className="@4xl:grid @4xl:grid-cols-2 @4xl:items-start @4xl:gap-x-12">
      <div>
      <WeekState round={round} />
      <p className="mt-3 text-[15px] text-soft">
        {who ?? "You"} · {ordinal(place)} of {of}
      </p>
      <p className="display mt-0.5 text-[46px] @lg:text-[56px]">
        <Count value={scored.total} delay={0.1} duration={1.1} /> points
      </p>
      {average != null && (
        <p className="mt-1 text-[15px]">
          <Change value={average} /> <span className="text-soft">average move</span>
        </p>
      )}
      {owned != null && (
        <p className="mt-1 text-[15px] text-soft">
          {owned === 0 ? "None of your five are" : owned === 1 ? "1 of your five is" : `${owned} of your five are`} in your wallet
        </p>
      )}
      {under}
      <WeekChart round={round} lock={lock} />
      </div>

      {/* Its own container, so each row is laid out for the width of this column. */}
      <div className="@container mt-7 @4xl:mt-0">
      <h2 className="text-[22px] font-semibold in-[.card]:text-[18px]">{who ? `${who}'s five` : "Your five"}</h2>
      <ul className="mt-2">
        {rows.map((r) => (
          <li key={r.slot} className="flex min-h-[68px] items-center gap-3 border-t border-line py-2 first:border-t-0 in-[.card]:-mx-5 in-[.card]:px-5 @lg:gap-5">
            <Coin src={r.image} name={r.name} size={36} ring={r.captain ? "captain" : undefined} solana={r.slot === "sol" || r.slot === "new"} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline text-[16px] font-semibold">
                <span className="line-clamp-2" title={r.name}>
                  {r.name}
                </span>
                {r.captain && <span className="ml-1.5 shrink-0 text-volt">×{r.times}</span>}
              </span>
              <span className="block text-[13px] text-soft">
                {r.at != null ? `${ordinal(r.at)} of ${r.size}` : "No price"} ·{" "}
                <Flash value={r.scored}>
                  {r.scored} {r.scored === 1 ? "point" : "points"}
                </Flash>
              </span>
              {r.context && <span className="block text-[13px] text-soft">{r.context}</span>}
            </span>
            {r.lock != null && r.end != null && (
              <span className="mono hidden text-[13px] whitespace-nowrap text-soft @xl:block">
                {usd(r.lock)} → {usd(r.end)}
              </span>
            )}
            {/* Too narrow for the chart too (a rail panel): the name and place keep the room. */}
            <span className="hidden @min-[21rem]:block">
              <Spark values={r.path} width={56} height={24} />
            </span>
            <MovePill value={r.moved} />
          </li>
        ))}
      </ul>
      {seals && (
        <>
          <SealChip round={round} />
          <SealChip round={round} kind="results" />
        </>
      )}
      </div>
      </div>
    </div>
  );
}
