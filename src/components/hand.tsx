import type { CSSProperties } from "react";
import { Flash } from "@/components/flash";
import { TokenLink } from "@/components/token-panel";
import { Coin, MovePill, Spark } from "@/components/ui";
import type { Slot } from "@/lib/scoring";
import { ordinal, usd } from "@/lib/time";

// A squad is five picks, and here each one is a card: its logo first, then how it is doing. Before the deadline a card
// shows the last 7 days; once the week is scoring it shows the pick's place in its list and what that place is worth.

export type Card = {
  /** The week the pick belongs to, so a tap can open the asset's panel for that week. */
  round: number;
  slot: Slot; assetKey: string; name: string; symbol: string; image: string | null;
  role?: "captain" | "vice";
  /** What the captain's points are multiplied by: 2, or 3 with the boost. */
  times?: number;
  /** Before the deadline: the list it was picked from, its price and its last 7 days. */
  list?: string; price?: number | null; change7d?: number | null; spark?: number[] | null;
  /** Once the week is scoring: its place in its list (null with no price), the list's size, its points, its move, its week. */
  scoring?: { at: number | null; size: number; points: number; moved: number | null; path: number[] | null };
};

function PickCard({ c, i }: { c: Card; i: number }) {
  const s = c.scoring;
  return (
    // As wide as a little under half a phone, so the next card always shows at the edge and says there is more.
    <li className="w-[9.75rem] shrink-0 snap-start @2xl:w-auto" style={{ "--i": i } as CSSProperties}>
      <TokenLink round={c.round} assetKey={c.assetKey} className="card lift flex h-full w-full flex-col p-3.5 text-left">
        <span className="flex items-start justify-between gap-2">
          <span className="relative flex">
            <Coin src={c.image} name={c.name} size={44} ring={c.role} solana={c.slot === "sol" || c.slot === "new"} />
            {c.role === "captain" && <span className="absolute -top-1.5 -right-2 rounded-md bg-volt px-1 text-[12px] leading-[18px] font-black text-ink">×{c.times ?? 2}</span>}
          </span>
          <MovePill value={s ? s.moved : c.change7d} className="min-w-0! text-[13px]!" />
        </span>
        <span className="mt-3 block truncate text-[16px] font-semibold" title={c.name}>
          {c.name}
        </span>
        <span className="flex items-baseline justify-between gap-2 text-[13px] text-soft">
          <span className="mono truncate">${c.symbol}</span>
          <span className="shrink-0">{s ? (s.at != null ? `${ordinal(s.at)} of ${s.size}` : "No price") : c.role === "captain" ? "Captain" : c.role === "vice" ? "Backup" : c.list}</span>
        </span>
        <Spark values={s ? s.path : c.spark} stretch width={120} height={36} className="mt-3" />
        <span className="mt-3 block">
          {s ? (
            <>
              <Flash value={s.points} className="display num text-[26px]">
                {s.points}
              </Flash>
              <span className="ml-1 text-[13px] text-soft">{s.points === 1 ? "point" : "points"}</span>
            </>
          ) : (
            <span className="mono text-[15px]">{c.price != null ? usd(c.price) : ""}</span>
          )}
        </span>
      </TokenLink>
    </li>
  );
}

/** The five, side by side: a row to swipe on a phone, five across when the column has the room. */
export function Hand({ cards, final, className = "" }: { cards: Card[]; /** A finished week: its cards turn over one at a time, once a visit. */ final?: boolean; className?: string }) {
  return (
    <div className={`@container ${className}`}>
      <ul data-final={final || undefined} className="hand -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] in-[.card]:-mx-5 in-[.card]:scroll-px-5 in-[.card]:px-5 @2xl:mx-0 @2xl:grid @2xl:grid-cols-5 @2xl:overflow-visible @2xl:px-0 in-[.card]:@2xl:mx-0 in-[.card]:@2xl:px-0">
        {cards.map((c, i) => (
          <PickCard key={c.slot} c={c} i={i} />
        ))}
      </ul>
    </div>
  );
}
