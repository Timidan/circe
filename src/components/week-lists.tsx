import { Flash } from "@/components/flash";
import { Tabs } from "@/components/tabs";
import { TokenLink } from "@/components/token-panel";
import { Coin, MovePill, Spark } from "@/components/ui";
import { roundAssets, type Round } from "@/lib/rounds";
import { SLOTS, type Slot } from "@/lib/scoring";
import { usd } from "@/lib/time";

/** Each list's name on a tab. */
export const SLOT_SHORT: Record<Slot, string> = { blue: "Blue chip", sol: "Solana", new: "New", stock: "Stock", gold: "Gold or fund" };
// Asset, size, price, 7-day chart, move. The columns follow the table's own width, not the screen's: narrow, only the
// move stays; from 34rem the price and chart join; from 46rem the size (market value, trading or liquidity) too.
// The number columns share any spare width with the name, so a wide table spreads out instead of opening a gap.
const ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 @[34rem]:grid-cols-[minmax(0,2fr)_minmax(7rem,1fr)_minmax(7.5rem,1fr)_5.5rem] @[46rem]:grid-cols-[minmax(0,2fr)_minmax(7.5rem,1fr)_minmax(7rem,1fr)_minmax(7.5rem,1fr)_5.5rem]";

const UNIT = /([\d.,]+)([KMBT]?)\s+(market value|traded today|liquidity)/;

/**
 * A list's note carries each asset's size as words: "$74.3B market value", "Pool opened 34 days ago, $310K liquidity".
 * The table shows the amount as a number and says what it measures once, in the column's heading.
 */
function size(note: string | null): { amount: string; label: string } | null {
  const m = note?.match(UNIT);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  // Older notes wrote a trillion as "1200.7B".
  const amount = m[2] === "B" && n >= 1000 ? `${(n / 1000).toFixed(2)}T` : m[1] + m[2];
  return { amount: `$${amount}`, label: m[3][0].toUpperCase() + m[3].slice(1) };
}

/** This week's five lists, one tab each, every asset with its price, its last 7 days and its move. */
export function WeekLists({ round }: { round: Round }) {
  const assets = roundAssets(round.id);
  const tabs = SLOTS.map((slot) => ({ slot, list: assets.filter((a) => a.slot === slot) })).filter((t) => t.list.length);
  if (!tabs.length) return null;
  return (
    <section aria-labelledby="week-lists" className="rise @container mt-12" style={{ "--d": "0.2s" } as React.CSSProperties}>
      <h2 id="week-lists" className="text-[22px] font-semibold">
        Week {round.id} pick lists
      </h2>
      <Tabs
        label={`Week ${round.id} pick lists`}
        className="mt-3"
        tabs={tabs.map(({ slot, list }) => ({
          id: slot,
          label: (
            <>
              {SLOT_SHORT[slot]}
              <span className="num font-normal text-soft [[aria-selected=true]_&]:text-chalk/75">{list.length}</span>
            </>
          ),
          panel: (
            <>
              {/* On every width: narrow, only the move is left, and it still needs to say which days it covers. */}
              <p className={`${ROW} pb-2 text-[13px] text-soft`} aria-hidden="true">
                <span>Asset</span>
                <span className="hidden text-right @[46rem]:block">{list.map((a) => size(a.note)).find(Boolean)?.label}</span>
                <span className="hidden text-right @[34rem]:block">Price</span>
                <span className="text-right @[34rem]:col-span-2">Last 7 days</span>
              </p>
              <ul>
                {list.map((a) => {
                  const price = a.price_now ?? a.price_listed;
                  return (
                    <li key={a.key} className="border-t border-line">
                      {/* The whole row opens the asset's panel. */}
                      <TokenLink round={round.id} assetKey={a.key} className={`${ROW} lift -mx-4 min-h-16 w-[calc(100%+2rem)] px-4 py-2 text-left`}>
                      <span className="flex min-w-0 items-center gap-3">
                        <Coin src={a.image} name={a.name} size={32} solana={slot === "sol" || slot === "new"} />
                        <span className="min-w-0">
                          <span className="mono block truncate text-[15px] font-semibold">${a.symbol}</span>
                          <span className="block truncate text-[13px] text-soft">{a.name}</span>
                        </span>
                      </span>
                      <span className="mono hidden text-right text-[15px] text-soft @[46rem]:block">{size(a.note)?.amount}</span>
                      <span className="hidden text-right @[34rem]:block">
                        {price != null && (
                          <Flash value={price} className="mono text-[15px]">
                            {usd(price)}
                          </Flash>
                        )}
                      </span>
                      <span className="hidden justify-end @[34rem]:flex">
                        <Spark values={a.spark ? (JSON.parse(a.spark) as number[]) : null} width={112} height={30} />
                      </span>
                      <span className="flex justify-end">
                        <MovePill value={a.change_7d} />
                      </span>
                      </TokenLink>
                    </li>
                  );
                })}
              </ul>
            </>
          ),
        }))}
      />
    </section>
  );
}
