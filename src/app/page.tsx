import Link from "next/link";
import { connection } from "next/server";
import type { CSSProperties } from "react";
import { Countdown } from "@/components/countdown";
import { Explainer } from "@/components/explainer";
import { Flash } from "@/components/flash";
import { FlipClock } from "@/components/flip-clock";
import { Flow } from "@/components/flow";
import { Icon } from "@/components/icons";
import { LiveRefresh } from "@/components/live";
import { Logo } from "@/components/logo";
import { Race } from "@/components/race";
import { WeekState } from "@/components/result";
import { RollingPick } from "@/components/rolling-pick";
import { Ticker } from "@/components/ticker";
import { Tabs } from "@/components/tabs";
import { Timeline } from "@/components/timeline";
import { TokenLink, TokenPanel } from "@/components/token-panel";
import { Attribution, button, Change, Coin, Disclaimer, logo, Network, Spark } from "@/components/ui";
import { SLOT_SHORT } from "@/components/week-lists";
import { now } from "@/lib/db";
import { ensureRound, openRoundId, roundAssets, squads, table, type Round, type RoundAsset } from "@/lib/rounds";
import { MIN_LIST, SLOTS } from "@/lib/scoring";
import { networkName } from "@/lib/seal";
import { latestRound, raceOf } from "@/lib/views";

// The front door: what the game is, the week as it stands, and the way in. Picking happens in the app.

const rise = (d: number) => ({ "--d": `${d}s` }) as CSSProperties;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const anyOf = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
// For the headline's rolling pick: up to four from a list, leading with names a newcomer already knows when the
// week has them, and only names short enough to sit on one line of the headline.
const KNOWN = ["BTC", "ETH", "SOL", "DOGE", "NVDA", "TSLA", "AAPL", "XAU", "XAG"];
const known = (a: RoundAsset) => (KNOWN.includes(a.symbol) ? KNOWN.indexOf(a.symbol) : KNOWN.length);
const rollable = (list: RoundAsset[]) => list.filter((a) => a.name.length <= 12).sort((a, b) => known(a) - known(b)).slice(0, 4);

// The card in the first screen's top right corner on a wide screen, a step lighter than the box it sits in.
const HERO_CARD = "lg:relative lg:col-start-2 lg:row-start-1 lg:mt-11 lg:mr-11 lg:mb-40 lg:w-auto lg:max-w-none lg:self-start lg:[--color-line:#2e2e2e] lg:[--color-pitch:var(--color-raised)]";

/** The one next step: into the app. Full width on phones, sized to its words from there up. */
function OpenApp() {
  return (
    <Link href="/app" className={`${button.primary} sm:w-auto sm:min-w-60`}>
      Open app
    </Link>
  );
}

export default async function Landing() {
  await connection(); // the clock, the counts and the prices depend on the time of the request
  const open = ensureRound(openRoundId());
  const latest = latestRound(open);
  const live = latest.id !== open.id && latest.status === "live" ? latest : undefined;
  const assets = roundAssets(open.id);
  const bySlot = SLOTS.map((slot) => assets.filter((a) => a.slot === slot));
  // A list under MIN_LIST assets sits out the week, as it does in the picker.
  const lists = bySlot.filter((l) => l.length >= MIN_LIST);
  // The explainer picks a real coin from each of this week's lists, a different one on each visit.
  const coins = bySlot.filter((l) => l.length).map((l) => anyOf(l)).map((a) => ({ name: a.name, image: a.image, solana: a.slot === "sol" || a.slot === "new" }));
  const entered = squads(open.id);
  // The headline rolls through real picks: a coin, a stock, a metal, and round again.
  const kinds = [[...bySlot[SLOTS.indexOf("blue")], ...bySlot[SLOTS.indexOf("sol")]], bySlot[SLOTS.indexOf("stock")], bySlot[SLOTS.indexOf("gold")]].map(rollable);
  const turns = Math.max(...kinds.map((k) => k.length));
  const picks = Array.from({ length: turns }, (_, turn) => kinds.filter((k) => k.length).map((k) => k[turn % k.length]))
    .flat()
    .map((a) => ({ name: a.name, image: a.image ? logo(a.image, 128) : null }));

  return (
    <>
      <LiveRefresh seconds={60} />
      <Ticker />
      <header className="sticky top-0 z-20 border-b border-line bg-night">
        <div className="shell flex h-16 items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex min-h-11 items-center">
              <Logo />
            </Link>
            <Network name={networkName()} />
          </div>
          <Link href="/app" className={button.secondary}>
            Open app
          </Link>
        </div>
      </header>

      <TokenPanel>
      <main>
        <div className="shell">
          {/* The first screen is one box with a current along its foot. On a wide screen the week's card sits in the
              box's top right corner, a step lighter; on a phone the card follows the box. */}
          <section className="grid grid-cols-1 gap-4 pt-4 [--card:clamp(30.25rem,31vw,40rem)] lg:grid-cols-[minmax(0,1fr)_var(--card)] lg:gap-0 lg:pt-6">
            <div className="relative isolate overflow-hidden rounded-[28px] bg-pitch lg:col-span-2 lg:col-start-1 lg:row-start-1">
              <Flow />
              {/* The foot of the box is left empty: that is where the current runs. */}
              <div className="@container px-6 pt-8 pb-32 sm:px-10 sm:pt-11 sm:pb-44 lg:w-[calc(100%-var(--card))] lg:pr-6 lg:pl-11">
                {/* The type is sized from the column it sits in: the widest line, "coins, stocks, gold.", is 7.8 times
                    the type size, so one 8.3th of the column always leaves it room, on any screen. */}
                <h1 className="rise display text-[length:clamp(28px,calc(100cqi/8.3),112px)]" style={rise(0)}>
                  Pick five from{" "}
                  <RollingPick words="coins, stocks, gold." spoken="coins, stocks and gold." picks={picks} />
                  <span className="text-volt">Beat your friends.</span>
                </h1>
                <p className="rise mt-5 text-[17px] text-pretty text-soft lg:text-[20px]" style={rise(0.08)}>
                  A free weekly game. No wallet needed.
                </p>
                <div className="rise mt-8 flex items-center gap-3" style={rise(0.16)}>
                  <OpenApp />
                  <a href="#how" className={`${button.link} shrink-0 px-3`}>
                    How it works
                    <Icon name="down" size={18} />
                  </a>
                </div>
                {/* With a week in play beside it, the week taking picks is said here, under the way in. */}
                {live && (
                  <p className="rise mt-6 text-[15px] text-soft" style={rise(0.2)}>
                    Week {open.id} picks close in <Countdown until={open.starts_at} from={now()} className="text-chalk" />
                    {entered.length ? ` · ${plural(entered.length, "player")} in` : ""}
                  </p>
                )}
              </div>
            </div>
            {/* The first screen shows the game being played: the week in play when there is one, else the week taking picks. */}
            {live ? (
              <LiveWeek round={live} className={HERO_CARD} />
            ) : (
              <ThisWeek round={open} lists={lists} players={entered.length} className={`max-w-[440px] ${HERO_CARD}`} />
            )}
          </section>

          <section id="how" aria-labelledby="how-title" className="mt-12 scroll-mt-24">
            <h2 id="how-title" className="text-[22px] font-semibold">
              How it works
            </h2>
            <div className="mt-3">
              <Explainer coins={coins} deadline={open.starts_at} />
            </div>
          </section>

          {/* Two real things side by side: the lists taking picks now, and the latest week's steps with its transactions. */}
          <section className="mt-12 grid items-start gap-4 lg:grid-cols-2">
            {live && <ThisWeek round={open} lists={lists} players={entered.length} />}
            <div className="card p-5">
              <h2 className="text-[18px] font-semibold">Every week is sealed on Solana</h2>
              <p className="mt-1 max-w-xl text-[15px] text-soft">Squads are fixed at the deadline and results at the end, each as a transaction anyone can open.</p>
              <Timeline round={latest} squads={latest.id === open.id ? entered.length : undefined} className="mt-5" />
            </div>
          </section>

          <section aria-labelledby="closes" className="card mt-12 flex flex-col items-center px-5 py-10 text-center lg:py-14">
            <h2 id="closes" className="text-[22px] font-semibold">
              Week {open.id} closes in
            </h2>
            <FlipClock until={open.starts_at} from={now()} className="mt-4 text-[40px] sm:text-[56px] lg:text-[72px]" />
            <div className="mt-8 flex w-full justify-center">
              <OpenApp />
            </div>
          </section>
        </div>
      </main>
      </TokenPanel>

      <footer className="shell mt-16">
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-line py-6 text-[13px] text-soft">
          <p>
            <Disclaimer />
          </p>
          <Link href="/app" className="flex min-h-11 items-center font-semibold text-chalk">
            Open app
          </Link>
        </div>
      </footer>
    </>
  );
}

/** The week taking picks, live: the clock to its deadline, who is in, and each list's top three movers, a tab per list. */
function ThisWeek({ round, lists, players, className = "" }: { round: Round; lists: RoundAsset[][]; players: number; className?: string }) {
  return (
    // Capped at the desktop column's width, so on a tablet the rows do not stretch their names away from their numbers.
    <section aria-labelledby="this-week" className={`rise card w-full p-5 ${className}`} style={rise(0.24)}>
      <h2 id="this-week" className="text-[15px] text-soft">
        Week {round.id} closes in
      </h2>
      <Countdown until={round.starts_at} from={now()} className="display block text-[44px] whitespace-nowrap lg:text-[52px]" />
      <p className="mt-1 text-[15px]">{players ? `${plural(players, "player")} in` : "Nobody in yet"}</p>
      {lists.length ? (
        <Tabs
          compact
          label="This week's lists"
          className="mt-5"
          tabs={lists.map((list) => {
            const slot = list[0].slot;
            // A copy: the lists keep their order for the rest of the page. Unpriced assets go last.
            const top = [...list].sort((a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity)).slice(0, 3);
            return {
              id: slot,
              label: SLOT_SHORT[slot],
              panel: (
                // Every list has at least three, so each panel is the same height and the card holds still between tabs.
                <>
                <p className="pb-1.5 text-right text-[13px] text-soft">Top movers, last 7 days</p>
                <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto_5.5rem] gap-x-3">
                  {top.map((a) => (
                    <li key={a.key} className="col-span-4 grid grid-cols-subgrid border-t border-line">
                      <TokenLink round={round.id} assetKey={a.key} className="lift col-span-4 -mx-5 grid h-14 grid-cols-subgrid items-center px-5 text-left">
                        <Coin src={a.image} name={a.name} size={28} solana={slot === "sol" || slot === "new"} />
                        <span className="min-w-0">
                          <span className="mono block truncate text-[14px] font-semibold">${a.symbol}</span>
                          <span className="block truncate text-[13px] text-soft">{a.name}</span>
                        </span>
                        <Spark values={a.spark ? (JSON.parse(a.spark) as number[]) : null} width={56} height={20} className="max-[359px]:hidden" />
                        <Change value={a.change_7d} className="col-start-4 text-right text-[14px]" />
                      </TokenLink>
                    </li>
                  ))}
                </ul>
                </>
              ),
            };
          })}
        />
      ) : (
        <p className="mt-5 border-t border-line pt-3 text-[15px] text-soft">Lists being prepared</p>
      )}
      {/* The credit sits under the prices it covers, as Coingecko's attribution guide asks. */}
      <p className="mt-3 text-[13px] text-soft">
        <Attribution />
      </p>
    </section>
  );
}

/** The week in play on the first screen: the race so far, the top of the table with each squad's five, and the way to the rest. */
async function LiveWeek({ round, className = "" }: { round: Round; className?: string }) {
  const { list, points } = await table(round);
  if (!list.length || !points) return null;
  const assets = roundAssets(round.id);
  const field = raceOf(round, list);
  return (
    <section aria-labelledby="live-week" className={`rise card w-full max-w-[440px] p-5 ${className}`} style={rise(0.24)}>
      <h2 id="live-week" className="sr-only">
        Week {round.id}, being played now
      </h2>
      <WeekState round={round} />
      <Race round={round} x={field.x} runners={field.runners} className="mt-4" />
      <ol className="mt-3">
        {list.slice(0, 3).map((s, i) => (
          <li key={s.id}>
            {/* Their whole week, pick by pick. */}
            <Link href={`/s/${s.id}`} className="lift -mx-5 grid min-h-14 grid-cols-[1.25rem_minmax(0,1fr)_auto_3.25rem] items-center gap-3 border-t border-line px-5">
              <span className="num text-[14px] text-soft">{i + 1}</span>
              <span className="truncate text-[16px] font-semibold">{s.nickname}</span>
              <span className="flex -space-x-1.5" aria-hidden="true">
                {SLOTS.filter((slot) => s.picks[slot]).map((slot) => {
                  const a = assets.find((x) => x.slot === slot && x.key === s.picks[slot]);
                  return <Coin key={slot} src={a?.image} name={a?.name ?? slot} size={24} ring={s.captain === slot ? "captain" : undefined} />;
                })}
              </span>
              <span className="num text-right text-[17px] font-semibold">{s.total != null && <Flash value={s.total}>{s.total.toFixed(1)}</Flash>}</span>
            </Link>
          </li>
        ))}
      </ol>
      {/* The card is the colour of a secondary button on a wide screen, so this one is drawn a step lighter than its card. */}
      <Link href={`/week/${round.id}`} className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-chalk/10 px-5 text-[16px] font-semibold transition-[scale,background-color] hover:bg-chalk/15 active:scale-[0.96]">
        Week {round.id} standings
      </Link>
      <p className="mt-3 text-[13px] text-soft">
        <Attribution />
      </p>
    </section>
  );
}
