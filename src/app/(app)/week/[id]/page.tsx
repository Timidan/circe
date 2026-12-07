import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Countdown } from "@/components/countdown";
import { Flash } from "@/components/flash";
import { ProofCheck, ShareButton } from "@/components/forms";
import { Icon } from "@/components/icons";
import { LiveRefresh } from "@/components/live";
import { Race } from "@/components/race";
import { Result, WeekState } from "@/components/result";
import { Timeline } from "@/components/timeline";
import { TokenLink } from "@/components/token-panel";
import { Disclaimer, Change, Coin, Panel, Section, Spark, WalletMark, button } from "@/components/ui";
import { now } from "@/lib/db";
import { benchmark, getRound, openRoundId, pricePaths, roundAssets, squadOf, table, tieBreakActual, type RoundAsset } from "@/lib/rounds";
import { SLOTS, change, squadScore, type Entry } from "@/lib/scoring";
import { explorerUrl } from "@/lib/seal";
import { currentPlayer } from "@/lib/session";
import { heldCoins } from "@/lib/wallet";
import { Tabs } from "@/components/tabs";
import { SLOT_SHORT } from "@/components/week-lists";
import { ordinal, percent, usd } from "@/lib/time";
import { raceOf } from "@/lib/views";

// A row of one list in "Every pick": place, asset, its price at the deadline and now (widest), the week's chart, move, points.
const PICK_ROW =
  "grid grid-cols-[1.25rem_minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 @[30rem]:grid-cols-[1.5rem_minmax(0,2fr)_minmax(7rem,1fr)_minmax(5rem,1fr)_3rem] @[30rem]:gap-x-4 @[46rem]:grid-cols-[1.5rem_minmax(0,2fr)_minmax(auto,1fr)_minmax(7rem,1fr)_minmax(5rem,1fr)_3rem]";

// Standings columns, by the table's own width and not the screen's. Narrow: place, captain, player, points. From 34rem:
// place, player, all five, points. From 46rem the captain's move and the tie-break guess join them, and the columns
// share the spare width, so a wide table spreads out instead of opening a gap in the middle.
const COLS =
  "-mx-4 grid-cols-[1.75rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 @[34rem]:grid-cols-[2rem_minmax(0,1fr)_auto_4.5rem] @[34rem]:gap-x-5 @[46rem]:grid-cols-[2rem_minmax(0,2fr)_minmax(auto,1.4fr)_minmax(4.75rem,1fr)_minmax(4rem,1fr)_minmax(4.5rem,1fr)] @[46rem]:gap-x-4";
const ROW = `${COLS} grid min-h-14 border-t border-line py-2 @[34rem]:min-h-16`;
const TITLE = "text-[22px] font-semibold lg:text-[56px] lg:leading-[1.04] lg:font-normal lg:tracking-[-0.04em]";

/** All five of a squad as logos, the captain ringed. Each logo carries its name for a pointer and a screen reader. */
function Five({ entry, find }: { entry: Entry; find: (slot: string, key?: string) => RoundAsset | undefined }) {
  return (
    <span className="hidden items-center gap-1.5 @[34rem]:flex">
      {SLOTS.filter((slot) => entry.picks[slot]).map((slot) => {
        const a = find(slot, entry.picks[slot]);
        const name = a?.name ?? entry.picks[slot]!;
        const label = entry.captain === slot ? `${name}, captain` : name;
        return (
          <span key={slot} role="img" aria-label={label} title={label}>
            <Coin src={a?.image} name={name} size={28} ring={entry.captain === slot ? "captain" : undefined} />
          </span>
        );
      })}
    </span>
  );
}

export default async function WeekPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const round = getRound(Number((await params).id));
  if (!round) notFound();
  const player = await currentPlayer();
  const { list, points } = await table(round);
  const assets = roundAssets(round.id);
  const find = (slot: string, key?: string) => assets.find((a) => a.slot === slot && a.key === key);
  const mineAt = player ? list.findIndex((s) => s.player_id === player.id) : -1;
  const back = (
    <Link href="/app" className={button.link}>
      <Icon name="left" size={18} />
      Back to this week
    </Link>
  );
  const footer = <footer className="mt-10 text-[13px] text-soft"><Disclaimer /></footer>;

  // Before the deadline only the names are public: the picks stay hidden until the week locks.
  if (round.status === "open") {
    return (
      <main>
        <LiveRefresh seconds={60} />
        {back}
        {/* Phones: the week, the clock and its button, then who is in. Wide: the clock's panel beside both. */}
        <div className="mt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-10">
          <div className="lg:col-start-1 lg:row-start-1">
            <h1 className={TITLE}>Week {round.id}</h1>
            <WeekState round={round} named={false} />
          </div>
          <Panel title="Picks close in" className="mt-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
            <Countdown until={round.starts_at} from={now()} className="display block text-[44px]" />
            <Link href="/pick" className={`mt-5 ${button.primary}`}>
              {mineAt >= 0 ? "Change your five" : "Pick your five"}
            </Link>
          </Panel>
          <Section delay={0.1} className="mt-12 lg:col-start-1 lg:row-start-2">
            <h2 className="text-[22px] font-semibold">{list.length ? `${list.length} ${list.length === 1 ? "squad" : "squads"} in` : "No squads yet"}</h2>
            <p className="mt-1 text-[15px] text-soft">Picks stay hidden until the deadline.</p>
            {list.length > 0 && (
              <ul className="mt-3 grid grid-cols-2 gap-x-6 lg:grid-cols-3">
                {list.map((s) => (
                  <li key={s.id} className="flex min-h-12 min-w-0 items-center border-t border-line text-[16px] font-semibold">
                    <span className="truncate">{s.nickname}</span>
                    <WalletMark linked={s.wallet} />
                    {s.player_id === player?.id && <span className="ml-1.5 font-normal text-soft">(you)</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        {footer}
      </main>
    );
  }

  const bench = benchmark(round);
  const actual = tieBreakActual(round);
  const btc = assets.find((a) => a.slot === "blue");
  const paths = pricePaths(round.id, round.starts_at);
  const final = round.status === "final";
  const mine = mineAt >= 0 && points ? list[mineAt] : null;
  const moveOf = (a?: RoundAsset) => (!a ? null : final ? a.change : change(a.price_lock, a.price_now ?? a.price_lock));
  const captainMove = (e: Entry) => {
    const m = moveOf(find(e.captain, e.picks[e.captain]));
    return (
      <span className="hidden text-right text-[14px] @[46rem]:block">
        <span className="sr-only">captain&apos;s move </span>
        <Change value={m == null ? null : m * 100} />
      </span>
    );
  };

  const standings = (
    <>
      <div aria-hidden="true" className={`${COLS} hidden min-h-9 pb-1 text-[13px] text-soft @[46rem]:grid`}>
        <span />
        <span />
        <span />
        <span className="text-right">Captain</span>
        <span className="text-right">Guess</span>
        <span className="text-right">Points</span>
      </div>
      <ol>
        {list.map((s, i) => {
          const cap = find(s.captain, s.picks[s.captain]);
          const me = i === mineAt;
          const guess = s.guess != null && actual != null ? percent(s.guess) : "";
          return (
            <li key={s.id} className={`${ROW} ${me ? "bg-volt/10 shadow-[inset_3px_0_0_var(--color-volt)]" : ""}`}>
              <span className={`num text-[14px] @[34rem]:text-[15px] ${i < 3 ? "font-bold text-chalk" : "text-soft"}`}>{i + 1}</span>
              <span className="@[34rem]:hidden">
                <Coin src={cap?.image} name={cap?.name ?? "?"} size={28} ring="captain" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-semibold">
                  {/* Their week, pick by pick, with how each pick did against its list. */}
                  <Link href={`/s/${s.id}`} className="underline-offset-4 hover:underline">
                    {s.nickname}
                  </Link>
                  {me && <span className="sr-only"> (you)</span>}
                  <WalletMark linked={s.wallet} />
                </span>
                <span className="block text-[12px] text-soft @[34rem]:text-[13px] @[46rem]:truncate" title={`Captain ${cap?.name ?? s.captain}${s.carried ? ", kept from last week" : ""}`}>
                  Captain {cap?.name ?? s.captain}
                  {s.carried ? ", kept from last week" : ""}
                  {guess && <span className="@[46rem]:hidden">, guessed {guess}</span>}
                </span>
              </span>
              <Five entry={s} find={find} />
              {captainMove(s)}
              <span className="num hidden text-right text-[15px] text-soft @[46rem]:block">
                {guess && <span className="sr-only">guessed </span>}
                {guess}
              </span>
              <span className="num text-right text-[17px] font-semibold @[34rem]:text-[20px]">
                {s.total != null && <Flash value={s.total}>{s.total.toFixed(1)}</Flash>}
              </span>
            </li>
          );
        })}
        {bench && points && (
          <li className={`${ROW} border-dashed text-soft`}>
            <span />
            <span className="@[34rem]:hidden">
              <Coin src={find("blue", bench.picks.blue)?.image} name="BT" size={28} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-semibold">The favourites</span>
              <span className="block truncate text-[12px] @[34rem]:text-[13px]">Top of every list</span>
            </span>
            <Five entry={bench} find={find} />
            {captainMove(bench)}
            <span className="hidden @[46rem]:block" />
            <span className="num text-right text-[17px] font-semibold @[34rem]:text-[20px]">{squadScore(bench, points).total.toFixed(1)}</span>
          </li>
        )}
      </ol>
      {actual != null && btc && (
        <p className="border-t border-line pt-2 text-[13px] text-soft">
          Ties go to the closest guess. {btc.name}: {percent(actual)}
          {final ? "" : " so far"}.
        </p>
      )}
    </>
  );

  const picks = (
    <Tabs
      label="Every pick, by list"
      compact
      tabs={SLOTS.map((slot) => ({
        slot,
        list: assets
          .filter((a) => a.slot === slot)
          .map((a) => ({ ...a, pts: points?.[slot]?.[a.key] ?? null, moved: moveOf(a), end: final ? a.price_final : (a.price_now ?? a.price_lock) }))
          .sort((a, b) => (b.pts ?? -1) - (a.pts ?? -1)),
      }))
        .filter(({ list }) => list.length)
        .map(({ slot, list }) => ({
          id: slot,
          label: (
            <>
              {SLOT_SHORT[slot]}
              <span className="num font-normal text-soft [[aria-selected=true]_&]:text-chalk/75">{list.length}</span>
            </>
          ),
          panel: (
            <ol>
              {list.map((a, i) => (
                <li key={a.key} className="border-t border-line">
                  <TokenLink round={round.id} assetKey={a.key} className={`${PICK_ROW} lift -mx-4 min-h-14 w-[calc(100%+2rem)] px-4 py-2 text-left`}>
                  <span className="num text-[13px] text-soft">{i + 1}</span>
                  <span className="flex min-w-0 items-center gap-3">
                    <Coin src={a.image} name={a.name} size={28} solana={slot === "sol" || slot === "new"} />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold" title={a.name}>
                        {a.name}
                      </span>
                      <span className="block text-[12px] text-soft">
                        <span className="mono">${a.symbol}</span>
                        {a.picked > 0 ? ` · ${a.picked} picked` : ""}
                      </span>
                    </span>
                  </span>
                  <span className="mono hidden text-right text-[13px] whitespace-nowrap text-soft @[46rem]:block">
                    {a.price_lock != null && a.end != null ? `${usd(a.price_lock)} → ${usd(a.end)}` : ""}
                  </span>
                  <span className="hidden justify-end @[30rem]:flex">
                    <Spark values={paths.get(a.key)} width={96} height={26} />
                  </span>
                  <Change value={a.moved == null ? null : a.moved * 100} className="text-right text-[13px]" />
                  <span className="num text-right text-[16px] font-semibold">{a.pts ?? ""}</span>
                  </TokenLink>
                </li>
              ))}
            </ol>
          ),
        }))}
    />
  );

  // The week step by step with its two transactions, the fingerprints they carry, and the check of your own squad.
  const sealed = round.seal_root && (
    <div className="max-w-xl">
      <Timeline round={round} squads={list.length} />
      <p className="mono mt-5 truncate text-[12px] text-soft" title={round.seal_root}>
        Entries root {round.seal_root}
      </p>
      {round.results_root && (
        <p className="mono mt-1 truncate text-[12px] text-soft" title={round.results_root}>
          Results root {round.results_root}
        </p>
      )}
      {mine && (
        <div className="mt-4">
          <ProofCheck squadId={mine.id} explorer={round.seal_tx ? explorerUrl(round.seal_tx) : null} />
        </div>
      )}
    </div>
  );
  const field = points && list.length ? raceOf(round, list, mine?.id) : null;

  const open = getRound(openRoundId());
  const inOpen = player && open ? squadOf(open.id, player.id) : undefined;
  const turn = !(mine && points) && open?.status === "open" && open.id !== round.id && (
    <Panel title={inOpen ? `Week ${open.id}` : "Your turn"} delay={0.2} className="mt-12 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:mt-0">
      <p className="text-[15px] text-soft">{inOpen ? "Your five are in. Picks close in" : `Week ${open.id} picks close in`}</p>
      <Countdown until={open.starts_at} from={now()} className="display block text-[40px]" />
      <Link href="/pick" className={`mt-5 ${inOpen ? `w-full ${button.secondary}` : button.primary}`}>
        {inOpen ? "Change your five" : "Pick your five"}
      </Link>
    </Panel>
  );

  return (
    <main>
      {round.status === "live" && <LiveRefresh seconds={60} />}
      {back}

      {/*
        One order on a phone: your week, then the week's tabs (table, every pick, seals). On a wide screen the tabs take
        the main column and your week sits beside them in the rail.
      */}
      <div className="mt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail)] lg:items-start lg:gap-x-10">
        {mine && points && (
          <Panel className="lg:col-start-2 lg:row-start-1">
            <Result round={round} squad={mine} points={points} assets={assets} place={mineAt + 1} of={list.length} seals={false} held={player?.wallet ? await heldCoins(player.wallet) : null} />
            <div className="mt-5">
              <ShareButton
                wide
                url={`/s/${mine.id}`}
                title="My circe week"
                text={`I'm ${ordinal(mineAt + 1)} of ${list.length} in week ${round.id} on circe. Think you can call the week better?`}
                label="Share your week"
              />
            </div>
          </Panel>
        )}

        <Section delay={0.15} className={`${mine && points ? "mt-12" : ""} @container lg:col-start-1 lg:row-start-1 lg:mt-0`}>
          <h1 id="standings" className={TITLE}>
            Week {round.id}
          </h1>
          {/* Your own week carries this line; without one it sits under the name. */}
          {!(mine && points) && <WeekState round={round} named={false} />}
          {field && <Race round={round} x={field.x} runners={field.runners} className="mt-5" />}
          <Tabs
            label="Week sections"
            className="mt-3 lg:mt-5"
            tabs={[
              { id: "standings", label: "Standings", panel: standings },
              { id: "picks", label: "Every pick", panel: picks },
              ...(sealed ? [{ id: "sealed", label: "On Solana", panel: sealed }] : []),
            ]}
          />
        </Section>
        {turn}
      </div>

      {footer}
    </main>
  );
}
