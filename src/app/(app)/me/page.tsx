import Link from "next/link";
import { connection } from "next/server";
import { CodeForm, CodeMaker } from "@/components/forms";
import { Icon } from "@/components/icons";
import { LiveRefresh } from "@/components/live";
import { Reminders } from "@/components/reminders";
import { Panel, Section, WalletAvatar, button, title } from "@/components/ui";
import { CopyAddress, WalletConnect } from "@/components/wallet";
import { firstRoundOf, seasonOf } from "@/lib/config";
import { chipsLeft, ensureRound, getRound, openRoundId, squadOf, streak, table } from "@/lib/rounds";
import { pushKey } from "@/lib/push";
import { CHIP_NAME } from "@/lib/scoring";
import { explorerUrl } from "@/lib/seal";
import { currentPlayer, heldWallet } from "@/lib/session";
import { ordinal, short } from "@/lib/time";
import { trophiesOf } from "@/lib/trophies";
import { mintTrophyForm } from "@/app/actions";
import { latestRound, seasonSoFar } from "@/lib/views";

/** This season's weeks the player entered, newest first: place, field size and points, live while the week is played. */
async function weeksOf(playerId: string, latest: number) {
  const weeks: { id: number; live: boolean; place: number; of: number; total: number | null }[] = [];
  for (let id = latest; id >= firstRoundOf(seasonOf(latest)); id--) {
    const round = getRound(id);
    if (!round || round.status === "open") continue;
    const { list } = await table(round);
    const at = list.findIndex((s) => s.player_id === playerId);
    if (at >= 0) weeks.push({ id, live: round.status === "live", place: at + 1, of: list.length, total: list[at].total });
  }
  return weeks;
}

export default async function Me({ searchParams }: { searchParams: Promise<{ mint?: string }> }) {
  await connection();
  // Why a trophy could not be minted, sent back by the mint action.
  const mintError = (await searchParams).mint;
  const player = await currentPlayer();
  const latest = latestRound(ensureRound(openRoundId()));
  const chips = player ? chipsLeft(player.id, openRoundId()) : null;
  const run = player ? streak(player.id) : 0;
  // A chip is only spent at the deadline, so one played this week still counts as left. Say it is in use instead.
  const thisWeek = player ? squadOf(openRoundId(), player.id)?.chip : null;
  const chipState = (c: "triple" | "shield") => (thisWeek === c ? "On this week" : chips?.[c] ? "1 left" : "Used");
  const season = player ? await seasonSoFar(player.id) : null;
  const weeks = player ? await weeksOf(player.id, latest.id) : [];
  const trophies = player ? trophiesOf(player.id) : [];
  // A wallet connected before any squad: shown as connected, with the next step.
  const held = player ? null : await heldWallet();
  const row = "flex min-h-14 items-center justify-between gap-3 border-t border-line";
  return (
    <main>
      {latest.status === "live" && <LiveRefresh seconds={60} />}
      {player && chips ? (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail)] lg:items-start lg:gap-10">
          <div>
            <Section className="mt-0 lg:mt-0">
              <div className="flex items-center gap-3">
                {player.wallet && <WalletAvatar address={player.wallet} size={44} />}
                <h1 className={title}>{player.nickname}</h1>
              </div>
            </Section>

            <Section delay={0.1} className="mt-8">
              {season && (
                <h2 className="flex items-baseline justify-between gap-3 text-[22px] font-semibold">
                  Season {season.season} so far
                  <span className="num text-[15px] font-normal text-soft">
                    Week {season.started} of {season.of}
                  </span>
                </h2>
              )}
              <div className={`mt-3 ${season ? "xl:grid xl:grid-cols-2 xl:gap-x-10" : ""}`}>
                {season && (
                  <ul>
                    <li className={row}>
                      <span className="text-[16px]">Points</span>
                      <span className="num text-[15px] font-semibold">{season.total.toFixed(1)}</span>
                    </li>
                    <li className={row}>
                      <span className="text-[16px]">Weeks played</span>
                      <span className="num text-[15px] font-semibold">
                        {season.played} of {season.started}
                      </span>
                    </li>
                    {season.best && (
                      <li className={row}>
                        <span className="text-[16px]">Best week</span>
                        <span className="num text-[15px] font-semibold">
                          Week {season.best.week}, {season.best.total.toFixed(1)}
                        </span>
                      </li>
                    )}
                    {season.captain && (
                      <li className={row}>
                        <span className="shrink-0 text-[16px]">Best captain</span>
                        <span className="min-w-0 truncate text-right text-[15px] font-semibold">
                          <span className="mono">${season.captain.symbol}</span>, {+season.captain.points.toFixed(1)} in week {season.captain.week}
                        </span>
                      </li>
                    )}
                  </ul>
                )}
                <ul>
                  <li className={row}>
                    <span className="text-[16px]">Weeks in a row</span>
                    <span className="num text-[15px] font-semibold">{run}</span>
                  </li>
                  <li className={row}>
                    <span className="text-[16px]">{CHIP_NAME.triple}</span>
                    <span className="text-[15px] font-semibold">{chipState("triple")}</span>
                  </li>
                  <li className={row}>
                    <span className="text-[16px]">{CHIP_NAME.shield}</span>
                    <span className="text-[15px] font-semibold">{chipState("shield")}</span>
                  </li>
                </ul>
              </div>
            </Section>

            {weeks.length > 0 && (
              <Section delay={0.12} className="mt-12">
                <h2 className="text-[22px] font-semibold">Week by week</h2>
                {/* On a wide screen the table is only as wide as its columns, so place and points stay beside the week and no rule runs on past them. */}
                <div aria-hidden="true" className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_5rem] gap-x-3 pb-1 text-[13px] text-soft lg:max-w-[27.5rem] lg:grid-cols-[10rem_9rem_7rem]">
                  <span />
                  <span className="text-right">Place</span>
                  <span className="text-right">Points</span>
                </div>
                <ul className="lg:max-w-[27.5rem]">
                  {weeks.map((w) => (
                    <li key={w.id}>
                      <Link
                        href={`/week/${w.id}`}
                        className="lift -mx-4 grid min-h-14 grid-cols-[minmax(0,1fr)_auto_5rem] items-center gap-x-3 border-t border-line px-4 py-2 lg:grid-cols-[10rem_9rem_7rem]"
                      >
                        <span className="text-[16px] font-semibold">
                          Week {w.id}
                          {w.live && <span className="ml-2 font-normal text-soft">Live</span>}
                        </span>
                        <span className="num text-right text-[15px] text-soft">
                          {ordinal(w.place)} of {w.of}
                        </span>
                        <span className="num text-right text-[17px] font-semibold">
                          {w.total?.toFixed(1) ?? "-"}
                          <span className="sr-only"> points</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {trophies.length > 0 && (
              <Section delay={0.13} className="mt-12">
                <h2 className="text-[22px] font-semibold">Trophies</h2>
                {mintError && (
                  <p role="alert" className="mt-2 text-[14px] text-down">
                    {mintError}
                  </p>
                )}
                {/* A shelf: one cup per win, in a row to swipe on a phone. The cup is drawn in Solana's gradient. */}
                <ul className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
                  {trophies.map((t) => (
                    <li key={`${t.kind}-${t.round_id}-${t.league_id}`} className="card flex w-[9.75rem] shrink-0 snap-start flex-col p-3.5">
                      <Icon name="leagues" size={32} className="[&_*]:stroke-[url(#sol-g)]" />
                      <span className="mt-3 text-[16px] font-semibold">{t.kind === "season" ? `Season ${seasonOf(t.round_id)}` : `Week ${t.round_id}`}</span>
                      <span className="truncate text-[13px] text-soft" title={t.league ?? undefined}>
                        {t.league ?? "All of circe"}
                      </span>
                      <span className="mt-3">
                        <span className="display num text-[26px]">{t.points.toFixed(1)}</span>
                        <span className="ml-1 text-[13px] text-soft">points</span>
                      </span>
                      {/* Minted on request only: it puts the nickname next to the wallet's address on Solana. */}
                      {t.mint ? (
                        <a href={explorerUrl(t.mint, "address")} target="_blank" rel="noreferrer" className="mt-2 flex min-h-11 items-center gap-1 text-[13px] text-soft hover:text-chalk">
                          On Solana <Icon name="external" size={12} />
                        </a>
                      ) : player.wallet ? (
                        <form action={mintTrophyForm} className="mt-2">
                          <input type="hidden" name="round" value={t.round_id} />
                          <input type="hidden" name="league" value={t.league_id} />
                          <input type="hidden" name="kind" value={t.kind} />
                          <button className="min-h-11 text-[13px] font-semibold text-volt">Mint to wallet</button>
                        </form>
                      ) : (
                        <span className="mt-2 text-[13px] text-soft">Link a wallet to mint</span>
                      )}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>

          {/* Not sticky: a made code makes the rail taller than a short screen. */}
          <div className="mt-12 space-y-4 lg:mt-0">
            <Panel
              title="Wallet"
              delay={0.14}
              action={
                player.wallet && (
                  <a href={explorerUrl(player.wallet, "address")} target="_blank" rel="noreferrer" className={button.link}>
                    Explorer
                    <Icon name="external" size={16} />
                  </a>
                )
              }
            >
              {player.wallet ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="mono min-w-0 truncate text-[15px] font-semibold" title={player.wallet}>
                      {short(player.wallet, 6, 6)}
                    </span>
                    <CopyAddress address={player.wallet} />
                  </div>
                  <p className="mt-2 text-[14px] text-soft">Sign in with it on any phone. When you pick, coins it holds on Solana are marked.</p>
                </>
              ) : (
                <>
                  <ul className="mb-4 text-[14px] text-soft">
                    <li>Your login on any phone.</li>
                    <li>Marks the coins you already hold when you pick.</li>
                    <li>Signs one message. Free, no transaction.</li>
                    <li>Your address stays private.</li>
                  </ul>
                  <WalletConnect label="Link a wallet" />
                </>
              )}
            </Panel>

            <Panel title="Reminders" delay={0.18}>
              <Reminders publicKey={pushKey} />
            </Panel>

            <Panel title="Move to another phone" delay={0.22}>
              <p className="mb-4 text-[14px] text-soft">{player.wallet ? "No wallet on the other phone? Make a code." : "No wallet? Make a code for the other phone."}</p>
              <CodeMaker />
            </Panel>
          </div>
        </div>
      ) : (
        <>
          <Section className="mt-0 lg:mt-0">
            <h1 className={title}>Sign in</h1>
            <p className="mt-1 text-[15px] text-soft">With a wallet or with a nickname. Both are free.</p>
          </Section>
          {/* Two ways in, drawn with the same weight: neither is the lesser one. */}
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Panel title="With a wallet" delay={0.1}>
              {held ? (
                <>
                  <p className="text-[15px]">
                    Connected: <span className="mono font-semibold">{short(held, 6, 6)}</span>
                  </p>
                  <p className="mt-1 mb-4 text-[14px] text-soft">Pick your five and it becomes your login.</p>
                  <Link href="/pick" className={`w-full ${button.secondary}`}>
                    Pick your five
                  </Link>
                </>
              ) : (
                <>
                  <p className="mb-4 text-[14px] text-soft">Phantom, Solflare or any Solana wallet. One free signature, no transaction.</p>
                  <WalletConnect label="Continue with a wallet" />
                </>
              )}
            </Panel>
            <Panel title="With a nickname" delay={0.14}>
              <p className="mb-4 text-[14px] text-soft">No wallet needed. You choose the nickname when you save your five.</p>
              <Link href="/pick" className={`w-full ${button.secondary}`}>
                Pick your five
              </Link>
            </Panel>
          </div>
          <div className="mt-4 lg:max-w-[calc(50%-0.5rem)]">
            <Panel title="Playing on another phone?" delay={0.18}>
              <CodeForm />
            </Panel>
          </div>
        </>
      )}
    </main>
  );
}
