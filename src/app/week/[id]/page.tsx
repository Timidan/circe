import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProofCheck, ShareButton } from "@/components/forms";
import { Icon } from "@/components/icons";
import { LiveRefresh } from "@/components/live";
import { Logo } from "@/components/logo";
import { Result, SealChip, WeekState } from "@/components/result";
import { Change, Coin, Section, Spark, WalletMark } from "@/components/ui";
import { ATTRIBUTION } from "@/lib/coingecko";
import { benchmark, getRound, pricePaths, roundAssets, table, tieBreakActual } from "@/lib/rounds";
import { SLOTS, change, squadScore } from "@/lib/scoring";
import { explorerUrl } from "@/lib/seal";
import { currentPlayer } from "@/lib/session";
import { SLOT_INFO } from "@/lib/slots";
import { ordinal, percent } from "@/lib/time";

export default async function WeekPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const round = getRound(Number((await params).id));
  if (!round) notFound();
  const player = await currentPlayer();
  const { list, points } = await table(round);
  const assets = roundAssets(round.id);
  const find = (slot: string, key?: string) => assets.find((a) => a.slot === slot && a.key === key);
  const mineAt = player ? list.findIndex((s) => s.player_id === player.id) : -1;
  const bench = benchmark(round);
  const actual = tieBreakActual(round);
  const btc = assets.find((a) => a.slot === "blue");
  const paths = pricePaths(round.id, round.starts_at);

  return (
    <main className="mx-auto max-w-md lg:max-w-5xl">
      <header className="py-4">
        <Link href="/" aria-label="longball home">
          <Logo />
        </Link>
      </header>

      {round.status === "open" ? (
        <Section className="mt-0">
          <WeekState round={round} />
          <h1 className="display mt-2 text-[44px]">{list.length} squads in so far</h1>
          <p className="mt-1 text-[15px] text-soft">Picks and places show here after the deadline.</p>
        </Section>
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
          <div className="lg:sticky lg:top-4">
            {round.status === "live" && <LiveRefresh />}
            {mineAt >= 0 && points ? (
              <Section className="mt-0">
                <h1 className="sr-only">Week {round.id}</h1>
                <Result round={round} squad={list[mineAt]} points={points} assets={assets} place={mineAt + 1} of={list.length} seals={false} />
                <div className="mt-4">
                  <ShareButton
                    wide
                    url={`/s/${list[mineAt].id}`}
                    title="My longball week"
                    text={`I'm ${ordinal(mineAt + 1)} of ${list.length} in week ${round.id} on longball. Think you can call the week better?`}
                    label="Share your week"
                  />
                </div>
              </Section>
            ) : (
              <Section className="mt-0">
                <WeekState round={round} />
                <h1 className="display mt-2 text-[44px]">{round.status === "final" ? "How it finished" : "How it stands"}</h1>
              </Section>
            )}
          </div>
          <div>
            <Section delay={0.15} className="mt-10 lg:mt-0">
              <div>
                <h2 className="text-[22px] font-semibold">Everyone</h2>
                <ol className="mt-2">
                  {list.map((s, i) => {
                    const cap = find(s.captain, s.picks[s.captain]);
                    const me = i === mineAt;
                    return (
                      <li
                        key={s.id}
                        className={`-mx-4 grid min-h-14 grid-cols-[1.75rem_auto_1fr_auto] items-center gap-x-3 border-t border-line px-4 py-2 ${me ? "bg-volt/10 shadow-[inset_3px_0_0_var(--color-volt)]" : ""}`}
                      >
                        <span className={`num text-[14px] ${i < 3 ? "font-bold text-chalk" : "text-soft"}`}>{i + 1}</span>
                        <Coin src={cap?.image} name={cap?.name ?? "?"} size={28} ring="captain" />
                        <span className="min-w-0">
                          <span className="block truncate text-[16px] font-semibold">
                            {s.nickname}
                            {me && <span className="sr-only"> (you)</span>}
                            <WalletMark linked={s.wallet} />
                          </span>
                          <span className="block truncate text-[12px] text-soft">
                            Captain {cap?.name}
                            {s.carried ? ", kept from last week" : ""}
                            {s.guess != null && actual != null ? `, guessed ${percent(s.guess)}` : ""}
                          </span>
                        </span>
                        <span className="num text-[17px] font-semibold">{s.total?.toFixed(1)}</span>
                      </li>
                    );
                  })}
                  {bench && points && (
                    <li className="-mx-4 grid min-h-14 grid-cols-[1.75rem_auto_1fr_auto] items-center gap-x-3 border-t border-dashed border-line px-4 py-2 text-soft">
                      <span />
                      <Coin src={find("blue", bench.picks.blue)?.image} name="BT" size={28} />
                      <span>
                        <span className="block text-[16px] font-semibold">The favourites</span>
                        <span className="block text-[12px]">Top of every list, {find("blue", bench.picks.blue)?.name} as captain</span>
                      </span>
                      <span className="num text-[17px] font-semibold">{squadScore(bench, points).total.toFixed(1)}</span>
                    </li>
                  )}
                </ol>
                {actual != null && btc && (
                  <p className="border-t border-line pt-2 text-[13px] text-soft">
                    Level scores go to the closer guess at {btc.name}&apos;s change: {percent(actual)}
                    {round.status === "final" ? "." : " so far."}
                  </p>
                )}
              </div>
            </Section>

            <Section delay={0.25} className="mt-10">
              <div>
                <h2 className="pb-2 text-[22px] font-semibold">Every pick</h2>
                {SLOTS.map((slot) => {
                  const inList = assets
                    .filter((a) => a.slot === slot)
                    .map((a) => ({
                      ...a,
                      pts: points?.[slot]?.[a.key] ?? null,
                      moved: round.status === "final" ? a.change : change(a.price_lock, a.price_now ?? a.price_lock),
                    }))
                    .sort((a, b) => (b.pts ?? -1) - (a.pts ?? -1));
                  if (!inList.length) return null;
                  return (
                    <details key={slot} className="group -mx-4 border-t border-line">
                      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-2">
                        <Coin src={inList[0].image} name={inList[0].name} size={32} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] font-semibold">{SLOT_INFO[slot].title}</span>
                          <span className="block truncate text-[13px] text-soft">Top: {inList[0].name}</span>
                        </span>
                        <Icon name="down" size={18} className="text-soft transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] group-open:rotate-180" />
                      </summary>
                      <ol className="pb-2">
                        {inList.map((a, i) => (
                          <li
                            key={a.key}
                            className="grid min-h-12 grid-cols-[1.25rem_auto_1fr_auto_auto_2.25rem] items-center gap-x-2.5 border-t border-line/60 px-4 py-1.5"
                          >
                            <span className="num text-[12px] text-soft">{i + 1}</span>
                            <Coin src={a.image} name={a.name} size={24} solana={slot === "sol" || slot === "new"} />
                            <span className="min-w-0">
                              <span className="block truncate text-[15px] font-semibold" title={a.name}>{a.name}</span>
                              <span className="block text-[12px] text-soft">
                                <span className="mono">${a.symbol}</span>
                                {a.picked > 0 ? `, ${a.picked} picked` : ""}
                              </span>
                            </span>
                            <Spark values={paths.get(a.key)} width={40} height={16} />
                            <Change value={a.moved == null ? null : a.moved * 100} className="text-[12px]" />
                            <span className="num text-right text-[15px] font-semibold">{a.pts ?? ""}</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  );
                })}
              </div>
            </Section>

            <Section delay={0.35} className="mt-10">
              <div>
                <h2 className="text-[22px] font-semibold">Sealed on Solana</h2>
                <p className="mt-1 text-[15px] text-soft">
                  All {round.seal_count} squads were fingerprinted together the moment week {round.id} closed, so no squad could change after
                  that.
                  {round.results_root ? " The final standings were fingerprinted the moment the week ended, so no result could change either." : ""}
                </p>
                <div className="mt-3">
                  <SealChip round={round} />
                </div>
                <p className="mono mt-1 truncate text-[12px] text-soft">entries root {round.seal_root}</p>
                {round.results_root && (
                  <>
                    <div className="mt-2">
                      <SealChip round={round} kind="results" />
                    </div>
                    <p className="mono mt-1 truncate text-[12px] text-soft">results root {round.results_root}</p>
                  </>
                )}
                {mineAt >= 0 && (
                  <div className="mt-3">
                    <ProofCheck squadId={list[mineAt].id} explorer={round.seal_tx ? explorerUrl(round.seal_tx) : null} />
                  </div>
                )}
              </div>
            </Section>
          </div>
        </div>
      )}

      <footer className="mt-10 text-[13px] text-soft">A game, not advice. {ATTRIBUTION}.</footer>
    </main>
  );
}
