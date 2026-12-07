import type { ReactNode } from "react";
import { Countdown } from "@/components/countdown";
import { Flash } from "@/components/flash";
import { Hand, type Card } from "@/components/hand";
import { Icon } from "@/components/icons";
import { Race, type Runner } from "@/components/race";
import { Timeline } from "@/components/timeline";
import { TokenLink } from "@/components/token-panel";
import { Change, Coin, Count, SolanaMark } from "@/components/ui";
import { now } from "@/lib/db";
import { pricePaths, type Points, type Round, type RoundAsset, type Squad } from "@/lib/rounds";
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

type Props = {
  round: Round; squad: Squad; points: Points; assets: RoundAsset[]; place: number; of: number; rules?: Rules; who?: string;
  /** Shown under the points: the home page puts the player's rivals and the share button here. */
  under?: ReactNode;
  /** Every squad's points through the week, for the race beside the score. Left out where the page draws its own. */
  race?: { x: number[]; runners: Runner[] };
  /** The week's steps and its two transactions on Solana, under the five. The week page has its own section for them. */
  seals?: boolean;
  /** What the player's linked wallet holds, for their own view only: never pass it on a page others can open. */
  held?: Set<string> | null;
};

/** One player's week: their points and place, their five as cards, the week as a race, and each pick against its list. */
export function Result({ round, squad, points, assets, place, of, rules, who, under, race, seals = true, held }: Props) {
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
  const owned = held ? rows.filter((r) => held.has(r.key)).length : null;
  const cards: Card[] = rows.map((r) => ({
    round: round.id, slot: r.slot, assetKey: r.key, name: r.name, symbol: r.symbol, image: r.image,
    role: r.captain ? "captain" : squad.vice === r.slot ? "vice" : undefined, times: r.times,
    scoring: { at: r.at, size: r.size, points: r.scored, moved: r.moved, path: r.path },
  }));

  return (
    // Sized by its column, not the screen: the same week reads as a phone card in a side column and spreads out in a wide one.
    <div className="@container">
      {/* A phone reads down: the score, the five, the race. A wide column sets the race beside the score and the five under both. */}
      <div className="@2xl:grid @2xl:grid-cols-[17rem_minmax(0,1fr)] @2xl:items-start @2xl:gap-x-10">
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
        </div>

        <section aria-label={who ? `${who}'s five` : "Your five"} className="mt-6 @2xl:col-span-2 @2xl:row-start-2">
          <Hand cards={cards} final={final} />
          {/* The five were fixed at the deadline: the transaction that fixed them, one tap away. */}
          {round.seal_tx && (
            <a href={explorerUrl(round.seal_tx)} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-2 text-[13px] text-soft transition-colors hover:text-chalk">
              <SolanaMark size={14} />
              Sealed at the deadline
              <span className="mono">{short(round.seal_tx, 6, 4)}</span>
              <Icon name="external" size={15} />
            </a>
          )}
        </section>

        {race && <Race round={round} x={race.x} runners={race.runners} className="mt-7 @2xl:col-start-2 @2xl:row-start-1 @2xl:mt-1" />}
      </div>

      {/* Each pick against its own list: the place is what scores, so the best and the middle of the list sit beside it. */}
      <div className="mt-8">
        <h2 className="text-[22px] font-semibold in-[.card]:text-[18px]">Against each list</h2>
        <ul className="mt-2">
          {rows.map((r) => (
            <li key={r.slot} className="border-t border-line first:border-t-0 in-[.card]:-mx-5">
              <TokenLink round={round.id} assetKey={r.key} className="lift flex min-h-[60px] w-full items-center gap-3 py-2 text-left in-[.card]:px-5 @lg:gap-5">
                <Coin src={r.image} name={r.name} size={32} ring={r.captain ? "captain" : undefined} solana={r.slot === "sol" || r.slot === "new"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline text-[15px] font-semibold">
                    <span className="truncate" title={r.name}>
                      {r.name}
                    </span>
                    {r.captain && <span className="ml-1.5 shrink-0 text-volt">×{r.times}</span>}
                  </span>
                  {r.context && <span className="block text-[13px] text-soft">{r.context}</span>}
                </span>
                {r.lock != null && r.end != null && (
                  <span className="mono hidden text-[13px] whitespace-nowrap text-soft @xl:block">
                    {usd(r.lock)} → {usd(r.end)}
                  </span>
                )}
                <span className="shrink-0 text-right">
                  <span className="num block text-[15px] font-semibold">{r.at != null ? `${ordinal(r.at)} of ${r.size}` : "No price"}</span>
                  <span className="block text-[13px] text-soft">
                    <Flash value={r.scored}>
                      {r.scored} {r.scored === 1 ? "point" : "points"}
                    </Flash>
                  </span>
                </span>
              </TokenLink>
            </li>
          ))}
        </ul>
      </div>

      {seals && round.seal_root && (
        <div className="mt-8">
          <h2 className="text-[22px] font-semibold in-[.card]:text-[18px]">Week {round.id}, step by step</h2>
          <Timeline round={round} squads={of} className="mt-4" />
        </div>
      )}
    </div>
  );
}
