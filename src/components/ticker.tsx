import { connection } from "next/server";
import { TickerPause } from "@/components/ticker-pause";
import { Change, Coin } from "@/components/ui";
import { ensureRound, openRoundId, roundAssets } from "@/lib/rounds";
import { usd } from "@/lib/time";

/** This week's lists running across the top of every page: logo, ticker, price and seven-day change. */
export async function Ticker() {
  await connection();
  const assets = roundAssets(ensureRound(openRoundId()).id);
  if (!assets.length) return null;
  const items = [...assets].sort((a, b) => Math.abs(b.change_7d ?? 0) - Math.abs(a.change_7d ?? 0));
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
