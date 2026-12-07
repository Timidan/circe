import Link from "next/link";
import { connection } from "next/server";
import { Countdown } from "@/components/countdown";
import { Icon } from "@/components/icons";
import { ShareButton } from "@/components/forms";
import { Hand, type Card } from "@/components/hand";
import { LiveRefresh } from "@/components/live";
import { LiveWeek } from "@/components/live-week";
import { LocalTime } from "@/components/local-time";
import { Reminders } from "@/components/reminders";
import { Result, WeekState } from "@/components/result";
import { Disclaimer, Coin, Count, MovePill, Panel, Section, button } from "@/components/ui";
import { Tabs, type Tab } from "@/components/tabs";
import { SLOT_SHORT, WeekLists } from "@/components/week-lists";
import { now } from "@/lib/db";
import { leaguesOf } from "@/lib/leagues";
import { pushKey } from "@/lib/push";
import { ensureRound, getRound, openRoundId, roundAssets, squadOf, squads, table, type Round } from "@/lib/rounds";
import { CHIP_NAME, SLOTS } from "@/lib/scoring";
import { currentPlayer, type Player } from "@/lib/session";
import { ordinal } from "@/lib/time";
import { latestRound, leagueStanding, raceOf, rivals, sampleFive } from "@/lib/views";
import { heldCoins } from "@/lib/wallet";

const FORMAT = { classic: "Classic", h2h: "Head to head", survivor: "Survivor" } as const;
// "1st of 4 new tokens": each list named the way the sentence reads.
const PLURAL = { blue: "blue chips", sol: "Solana tokens", new: "new tokens", stock: "stocks", gold: "gold and funds" } as const;

/** The app's first screen: the week taking picks, the week in play, your leagues and this week's lists. Anyone can look; picking asks for a nickname. */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await connection(); // deadlines and tables depend on the time of the request
  const player = await currentPlayer();
  const open = ensureRound(openRoundId());
  const latest = latestRound(open);
  const played = latest.id !== open.id ? latest : undefined;
  const before = played && played.status === "live" && played.id > 1 ? getRound(played.id - 1) : undefined;
  const entered = player ? squadOf(open.id, player.id) : undefined;
  // Straight after saving, the page says so once, and offers a first-time player the next thing to do.
  const saved = (await searchParams).saved === "1" && !!player && !!entered;
  // A player with a squad in the week in play sees that week first; everyone else sees the clock on the week taking picks.
  const playing = player && played && squadOf(played.id, player.id) ? played : undefined;
  // The rail is one block of tabs: the week in play's top five, the best five of the last 7 days, your leagues.
  const sample = entered ? null : sampleFive(open);
  // Someone not in the week in play sees it whole under the clock (the race, the top three), so the rail leaves its top five out.
  const watching = !playing && played?.status === "live" ? played : undefined;
  const railTabs: Tab[] = [
    ...(played && !watching ? [{ id: "top", label: "Top five", panel: <TopFive round={played} /> }] : []),
    ...(sample ? [{ id: "best", label: "Best five", panel: <BestFive sample={sample} /> }] : []),
    ...(player ? [{ id: "leagues", label: "Leagues", panel: <YourLeagues player={player} round={played ?? open} /> }] : []),
  ];

  return (
    // `data-wide`: on a very wide screen this page's column grows to hold a third column (globals.css).
    <main data-wide>
      <LiveRefresh seconds={60} />
      <h1 className="sr-only">{player ? "Your week on circe" : "This week on circe"}</h1>
      {saved && player && (
        <p role="status" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[16px] font-semibold lg:mb-8">
          <span className="flex items-center gap-2">
            <Icon name="check" size={18} className="text-volt" />
            Week {open.id} picks saved
          </span>
          {leaguesOf(player.id).length === 0 && (
            <Link href="/leagues/new" className={button.link}>
              Start a league
            </Link>
          )}
        </p>
      )}

      {/*
        Three blocks, in the order you act on a phone: your week, the rail (next week, standings, last result), the
        long lists. On a wide screen the rail sits beside the other two and scrolls with the page.
      */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail)] lg:items-start lg:gap-x-10 min-[100rem]:grid-cols-[22rem_minmax(0,1fr)_var(--rail)]">
        <div className="lg:col-start-1 min-[100rem]:col-start-2">
          {playing && player ? <YourWeek round={playing} player={player} /> : <OpenWeek round={open} player={player} hero delay={0.05} />}
          {!player && (
            <Link href="/#how" className={`mt-1 ${button.link}`}>
              How it works
            </Link>
          )}
          {watching && <LiveWeek round={watching} className="mt-8 max-w-2xl" delay={0.12} />}
        </div>

        <div className="mt-12 space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 min-[100rem]:col-start-3">
          {playing && <OpenWeek round={open} player={player} delay={0.1} />}
          {railTabs.length === 1 ? (
            <Panel title={railTabs[0].label} delay={0.15}>
              {railTabs[0].panel}
            </Panel>
          ) : railTabs.length > 1 ? (
            <Panel delay={0.15}>
              <Tabs compact label="Standings, best five and leagues" tabs={railTabs} />
            </Panel>
          ) : null}
          {player && before && <LastResult round={before} player={player} />}
        </div>

        {/* The markets: under your week, or a column of their own down the left of a very wide screen. */}
        <div className="lg:col-start-1 min-[100rem]:row-span-2 min-[100rem]:row-start-1 min-[100rem]:[&>section]:mt-0">
          <WeekLists round={open} />
        </div>
      </div>

      <footer className="mt-12 text-[13px] text-soft"><Disclaimer /></footer>
    </main>
  );
}

/** The week in play, or just finished: your points, the week as a chart, and where your five stand. */
async function YourWeek({ round, player }: { round: Round; player: Player }) {
  const { list, points } = await table(round);
  const i = list.findIndex((s) => s.player_id === player.id);
  if (i < 0 || !points) return <Leader round={round} />;
  // Share and the full table sit right under the points they act on, before the chart and the five.
  const actions = (
    <div className="mt-5 grid max-w-md grid-cols-2 gap-3">
      <div>
        <ShareButton
          wide
          url={`/s/${list[i].id}`}
          title="My circe week"
          text={`I'm ${ordinal(i + 1)} of ${list.length} in week ${round.id} on circe. Think you can call the week better?`}
          label="Share"
        />
      </div>
      <Link href={`/week/${round.id}#standings`} className={`w-full ${button.secondary}`}>
        Full table
      </Link>
    </div>
  );
  return (
    <Section className="lg:mt-0">
      <Result
        round={round}
        squad={list[i]}
        points={points}
        assets={roundAssets(round.id)}
        place={i + 1}
        of={list.length}
        held={player.wallet ? await heldCoins(player.wallet) : null}
        race={raceOf(round, list, list[i].id)}
        under={
          <>
            <Rivals round={round} player={player} />
            {actions}
          </>
        }
      />
    </Section>
  );
}

/** The week in play's line (live, time left), its top five and the way to the full table. A panel of the rail's tabs. */
async function TopFive({ round }: { round: Round }) {
  const { list } = await table(round);
  if (!list.length) return <p className="text-[15px] text-soft">Nobody in yet</p>;
  return (
    <>
      <WeekState round={round} />
      <ol className="mt-2">
        {list.slice(0, 5).map((s, i) => (
          <li key={s.id} className="-mx-5 grid min-h-14 grid-cols-[1.75rem_1fr_auto] items-center gap-2 border-t border-line px-5 first:border-t-0">
            <span className="num text-[15px] text-soft">{i + 1}</span>
            <span className="text-[16px] font-semibold">{s.nickname}</span>
            <span className="num text-[17px] font-semibold">{s.total?.toFixed(1)}</span>
          </li>
        ))}
      </ol>
      <Link href={`/week/${round.id}#standings`} className={`mt-4 w-full ${button.secondary}`}>
        Week {round.id} standings
      </Link>
    </>
  );
}

/** The leader's whole week, when your own cannot be shown yet. The rail already has the top five. */
async function Leader({ round }: { round: Round }) {
  const { list, points } = await table(round);
  if (!list.length || !points) return null;
  return (
    <Section delay={0.05} className="lg:mt-0">
      <Result round={round} squad={list[0]} points={points} assets={roundAssets(round.id)} place={1} of={list.length} who={list[0].nickname} race={raceOf(round, list, list[0].id, list[0].nickname)} />
    </Section>
  );
}

/**
 * The week taking picks: a live clock to the deadline, and your five or the button to pick them. `hero` sets it
 * unboxed at the top of the main column with the clock large; otherwise it is the rail's first panel.
 */
function OpenWeek({ round, player, hero, delay }: { round: Round; player: Player | null; hero?: boolean; delay: number }) {
  const assets = roundAssets(round.id);
  const entered = squads(round.id);
  const mine = player ? entered.find((s) => s.player_id === player.id) : undefined;
  const names = entered.slice(0, 6).map((s) => s.nickname).join(", ");
  // In the hero: "Pick your five" sits beside the clock on a wide screen; once you are in, the button follows your
  // five, sized to its words. In a panel it fills the width.
  const place = !hero ? "mt-4 w-full" : mine ? "mt-5 w-full lg:w-auto lg:min-w-60 lg:self-start" : "mt-6 lg:mt-0 lg:w-auto lg:min-w-60";

  // At the top of the page the five are cards, with each pick's last 7 days: the week has not started scoring.
  const cards: Card[] = !mine || !hero ? [] : SLOTS.filter((slot) => mine.picks[slot]).flatMap((slot) => {
    const a = assets.find((x) => x.slot === slot && x.key === mine.picks[slot]);
    return a ? [{
      round: round.id, slot, assetKey: a.key, name: a.name, symbol: a.symbol, image: a.image,
      role: mine.captain === slot ? ("captain" as const) : mine.vice === slot ? ("vice" as const) : undefined, times: mine.chip === "triple" ? 3 : 2,
      list: SLOT_SHORT[slot], price: a.price_now ?? a.price_listed, change7d: a.change_7d, spark: a.spark ? (JSON.parse(a.spark) as number[]) : null,
    }] : [];
  });
  const five = mine && hero ? (
    <div className="mt-5">
      <Hand cards={cards} />
      <p className="mt-3 text-[14px] text-soft">
        {mine.carried ? "Kept from last week. " : ""}Hidden until the deadline.
        {mine.chip ? ` Boost: ${CHIP_NAME[mine.chip]}.` : ""}
      </p>
    </div>
  ) : mine && (
    <div className={hero ? "mt-5" : ""}>
      <ul className={`flex justify-between ${hero ? "lg:max-w-lg" : ""}`}>
        {SLOTS.filter((slot) => mine.picks[slot]).map((slot) => {
          const a = assets.find((x) => x.slot === slot && x.key === mine.picks[slot]);
          return (
            <li key={slot} className="flex w-[19%] flex-col items-center gap-1 text-center">
              <Coin src={a?.image} name={a?.name ?? slot} size={44} ring={mine.captain === slot ? "captain" : mine.vice === slot ? "vice" : undefined} solana={slot === "sol" || slot === "new"} />
              <span className="mono mt-0.5 w-full truncate text-[12px] font-semibold">${a?.symbol}</span>
              {/* What you entered, not how it moved last week: the week has not started scoring. */}
              <span className={`text-[12px] ${mine.captain === slot ? "font-semibold text-volt" : "text-soft"}`}>{mine.captain === slot ? `Captain ${mine.chip === "triple" ? "\u00d73" : "\u00d72"}` : mine.vice === slot ? "Backup" : "\u00a0"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[14px] text-soft">
        {mine.carried ? "Kept from last week. " : ""}Hidden until the deadline.
        {mine.chip ? ` Boost: ${CHIP_NAME[mine.chip]}.` : ""}
      </p>
    </div>
  );
  const action = mine ? (
    <Link href="/pick" className={`${button.secondary} ${place}`}>
      Change your five
    </Link>
  ) : assets.length ? (
    <Link href="/pick" className={`${button.primary} ${place}`}>
      Pick your five
    </Link>
  ) : (
    <p className={`text-[15px] ${hero ? "mt-6 lg:mt-0" : "mt-4"}`}>Lists being prepared. Check back soon.</p>
  );
  const rest = (
    <>
      {/* The wallet button in the header is optional: say so where the stranger decides. */}
      {!player && assets.length > 0 && <p className="mt-3 text-[14px] text-soft">Play with a nickname. No wallet needed.</p>}
      <p className="mt-3 text-[14px] text-soft">
        {entered.length ? `${entered.length} in · ${names}${entered.length > 6 ? ` and ${entered.length - 6} more` : ""}` : "Nobody in yet"}
      </p>
      {/* Right after entering is when a reminder for next week makes sense; it disappears once it is on. */}
      {mine && <Reminders publicKey={pushKey} compact />}
    </>
  );

  if (!hero)
    return (
      <Panel
        title={`Week ${round.id}`}
        action={
          <p className="text-[15px] text-soft">
            Picks close in <Countdown until={round.starts_at} from={now()} className="text-chalk" />
          </p>
        }
        delay={delay}
      >
        {five}
        {action}
        {rest}
      </Panel>
    );

  // Not in yet: the clock with the button beside it on a wide screen. In: the clock, your five, then the button, one under the other.
  return (
    <Section delay={delay} className="lg:mt-0">
      <div className={`flex flex-col ${mine ? "" : "lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-8 lg:gap-y-5"}`}>
        <div>
          <h2 className="text-[17px] text-soft">Week {round.id} picks close in</h2>
          <Countdown until={round.starts_at} from={now()} className="display block text-[56px] lg:text-[80px]" />
          <p className="text-[13px] text-soft">
            <LocalTime t={round.starts_at} as="deadline" />
          </p>
        </div>
        {five}
        {action}
      </div>
      {rest}
    </Section>
  );
}

/** Your leagues, your place in each, and the way to start one. A panel of the rail's tabs. */
function YourLeagues({ player, round }: { player: Player; round: Round }) {
  const leagues = leaguesOf(player.id);
  return (
    <>
      {leagues.length === 0 && <p className="text-[15px] text-soft">No leagues yet</p>}
      <ul>
        {leagues.slice(0, 4).map((l) => (
          <li key={l.id}>
            <Link href={`/l/${l.code}`} className="lift -mx-5 flex min-h-16 items-center justify-between gap-3 border-t border-line px-5 py-2">
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-semibold">{l.name}</span>
                <span className="block text-[13px] text-soft">{FORMAT[l.rules.format]}</span>
              </span>
              <span className="num shrink-0 text-[15px] font-semibold">{leagueStanding(l, round, player.id)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link href="/leagues/new" className={`w-full ${button.secondary}`}>
          Start one
        </Link>
        <Link href="/leagues" className={`w-full ${button.secondary}`}>
          All leagues
        </Link>
      </div>
    </>
  );
}

async function LastResult({ round, player }: { round: Round; player: Player }) {
  const { list } = await table(round);
  const i = list.findIndex((s) => s.player_id === player.id);
  const mine = list[i];
  // The whole panel is the row: it opens the week's final table.
  return (
    <Panel delay={0.2}>
      <Link href={`/week/${round.id}`} className="lift -m-5 flex min-h-16 items-center justify-between gap-3 rounded-[18px] p-5">
        <span>
          <span className="block text-[16px] font-semibold">Week {round.id}, final</span>
          <span className="block text-[13px] text-soft">{i >= 0 ? `You finished ${ordinal(i + 1)} of ${list.length}` : `${list.length} squads`}</span>
        </span>
        {mine?.total != null && <Count value={mine.total} className="display text-[26px]" />}
      </Link>
    </Panel>
  );
}

/**
 * The scoring rule on this week's real lists, before anyone has played: the best pick in each list over the last
 * 7 days, what each would have scored, and the total. One look shows that place in a list is what counts.
 */
function BestFive({ sample }: { sample: NonNullable<ReturnType<typeof sampleFive>> }) {
  return (
    <>
      <p className="text-[14px] text-soft">The best of each list over the last 7 days</p>
      <ul className="mt-2">
        {sample.best.map((p) => (
          <li key={p.slot} className="-mx-5 flex min-h-16 items-center gap-3 border-t border-line px-5 first:border-t-0">
            <Coin src={p.image} name={p.name} size={36} ring={p.captain ? "captain" : undefined} solana={p.slot === "sol" || p.slot === "new"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">
                {p.name}
                {p.captain && <span className="ml-1.5 text-volt">×2</span>}
              </span>
              <span className="block truncate text-[13px] text-soft">
                1st of {p.size} {PLURAL[p.slot]}
              </span>
            </span>
            <MovePill value={p.moved} />
            <span className="w-12 text-right">
              <span className="num block text-[17px] font-semibold">{+(p.points * (p.captain ? 2 : 1)).toFixed(1)}</span>
              <span className="block text-[12px] whitespace-nowrap text-soft">{p.captain ? `${p.points} × 2` : "points"}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="-mx-5 mt-2 flex items-baseline justify-between border-t border-line px-5 pt-3">
        <span className="text-[15px] text-soft">Total</span>
        <span className="num text-[17px] font-semibold">{sample.bestTotal} points</span>
      </p>
    </>
  );
}

/** Who you are chasing this week, and your head-to-head scores: a reason to look again before Sunday. */
async function Rivals({ round, player }: { round: Round; player: Player }) {
  const { chase, matches } = await rivals(round, player);
  if (!chase && !matches.length) return null;
  return (
    <div className="mt-3 space-y-1 text-[15px]">
      {chase && <p className="font-semibold">{chase}</p>}
      {matches.map((m) => {
        const ahead = m.mine != null && m.theirs != null && m.mine > m.theirs;
        const behind = m.mine != null && m.theirs != null && m.mine < m.theirs;
        return (
          <p key={m.id} className="num text-soft">
            {m.league}: <span className={ahead ? "font-semibold text-volt" : "text-chalk"}>You {m.mine?.toFixed(1) ?? "-"}</span> –{" "}
            <span className={behind ? "font-semibold text-volt" : "text-chalk"}>
              {m.theirs?.toFixed(1) ?? "-"} {m.opponent}
            </span>
          </p>
        );
      })}
    </div>
  );
}
