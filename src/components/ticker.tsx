import { connection } from "next/server";
import { TickerPause } from "@/components/ticker-pause";
import { Change, Coin } from "@/components/ui";
import { ensureRound, openRoundId, roundAssets } from "@/lib/rounds";
import type { Slot } from "@/lib/scoring";
import { usd } from "@/lib/time";

const LEAD: Slot[] = ["blue", "stock", "gold", "sol", "new"];

/** This week's lists running across the top of every page: logo, ticker, price and seven-day change. */
export async function Ticker() {
  await connection();
  const assets = roundAssets(ensureRound(openRoundId()).id);
  if (!assets.length) return null;
  // Names a newcomer knows lead: blue chips, stocks and gold, then Solana tokens, new tokens last. Sorting by the size of
  // the move put a +1,000% memecoin first on every page. Within a list, the list's own order (largest first).
  const items = [...assets].sort((a, b) => LEAD.indexOf(a.slot) - LEAD.indexOf(b.slot));
  const row = (copy: number) =>
    items.map((a) => (
      <li key={`${copy}-${a.slot}-${a.key}`} className="flex shrink-0 items-center gap-1.5 px-3" aria-hidden={copy ? "true" : undefined}>
        <Coin src={a.image} name={a.name} size={16} />
        <span className="mono text-[12px] font-bold">{a.symbol}</span>
        <span className="mono text-[12px] text-soft">{usd(a.price_now ?? a.price_listed)}</span>
        <Change value={a.change_7d} className="text-[12px]" />
      </li>
    ));
  return (
    <section className="ticker relative overflow-hidden border-b border-line bg-pitch pr-11" aria-label="This week's lists: price and seven-day change">
      <ul className="ticker-track flex h-8 w-max items-center" style={{ "--t": `${items.length * 2.2}s` } as React.CSSProperties}>
        {row(0)}
        {row(1)}
      </ul>
      <TickerPause />
    </section>
  );
}
