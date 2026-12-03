import { Flash } from "@/components/flash";
import { Tabs } from "@/components/tabs";
import { Coin, MovePill, Spark } from "@/components/ui";
import { roundAssets, type Round } from "@/lib/rounds";
import { SLOTS, type Slot } from "@/lib/scoring";
import { usd } from "@/lib/time";

/** Each list's name on a tab. */
export const SLOT_SHORT: Record<Slot, string> = { blue: "Blue chip", sol: "Solana", new: "New", stock: "Stock", gold: "Gold or fund" };
// Asset, size, price, 7-day chart, move. Below the wide layout the column is phone-width, so only the move stays;
// the size (market value, trading or liquidity) joins in the widest column.
const ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 lg:grid-cols-[minmax(0,1fr)_7rem_7.5rem_5.5rem] xl:grid-cols-[minmax(0,1fr)_7.5rem_7rem_7.5rem_5.5rem]";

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
    <section aria-labelledby="week-lists" className="rise mt-12" style={{ "--d": "0.2s" } as React.CSSProperties}>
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
              <span className="num opacity-70">{list.length}</span>
            </>
          ),
          panel: (
            <>
              <p className={`${ROW} hidden pb-2 text-[13px] text-soft lg:grid`} aria-hidden="true">
                <span>Asset</span>
                <span className="hidden text-right xl:block">{list.map((a) => size(a.note)).find(Boolean)?.label}</span>
                <span className="text-right">Price</span>
                <span className="text-right">7 days</span>
                <span className="text-right">Move</span>
              </p>
              <ul>
                {list.map((a) => {
                  const price = a.price_now ?? a.price_listed;
                  return (
                    <li key={a.key} className={`${ROW} min-h-16 border-t border-line py-2`}>
                      <span className="flex min-w-0 items-center gap-3">
                        <Coin src={a.image} name={a.name} size={32} solana={slot === "sol" || slot === "new"} />
                        <span className="min-w-0">
                          <span className="mono block truncate text-[15px] font-semibold">${a.symbol}</span>
                          <span className="block truncate text-[13px] text-soft">{a.name}</span>
                        </span>
                      </span>
                      <span className="mono hidden text-right text-[15px] text-soft xl:block">{size(a.note)?.amount}</span>
                      <span className="hidden text-right lg:block">
                        {price != null && (
                          <Flash value={price} className="mono text-[15px]">
                            {usd(price)}
                          </Flash>
                        )}
                      </span>
                      <span className="hidden justify-end lg:flex">
                        <Spark values={a.spark ? (JSON.parse(a.spark) as number[]) : null} width={112} height={30} />
                      </span>
                      <span className="flex justify-end">
                        <MovePill value={a.change_7d} />
                      </span>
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
