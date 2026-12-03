import Link from "next/link";
import { connection } from "next/server";
import { ShareButton } from "@/components/forms";
import { LiveRefresh } from "@/components/live";
import { Logo } from "@/components/logo";
import { Reminders } from "@/components/reminders";
import { Result } from "@/components/result";
import { Change, Coin, Count, MovePill, Section, WalletAvatar, button } from "@/components/ui";
import { WalletConnect } from "@/components/wallet";
import { ATTRIBUTION } from "@/lib/coingecko";
import { leaguesOf } from "@/lib/leagues";
import { pushKey } from "@/lib/push";
import { ensureRound, getRound, openRoundId, roundAssets, squadOf, squads, table, type Round } from "@/lib/rounds";
import { FULL_RANGE_FROM, SLOTS, pointsRange } from "@/lib/scoring";
import { currentPlayer, type Player } from "@/lib/session";
import { MIN_LIST } from "@/lib/slots";
import { ordinal } from "@/lib/time";
import { latestRound, leagueStanding, rivals, sampleFive } from "@/lib/views";

const FORMAT = { classic: "Classic", h2h: "Head to head", survivor: "Survivor" } as const;
// "First of 4 new tokens": each list named the way the sentence reads.
const PLURAL = { blue: "blue chips", sol: "Solana tokens", new: "new tokens", stock: "stocks", gold: "gold and funds" } as const;
const RULES = [
  `Pick one from each list: a blue-chip coin, a Solana token, a new Solana token, a stock, and gold or a fund. A list with fewer than ${MIN_LIST} assets in a week sits out, and you pick one fewer.`,
  "Each pick is ranked against the rest of its list by how much its price rises in the week after picks close. Even in a week when everything falls, the one that falls least comes first.",
  `In a list of ${FULL_RANGE_FROM} or more, first scores ${pointsRange(FULL_RANGE_FROM)[0]} and last scores ${pointsRange(FULL_RANGE_FROM)[1]}, spaced evenly between. A smaller list has a narrower range: in a list of 5, from ${pointsRange(5)[0]} down to ${pointsRange(5)[1]}.`,
  "Your captain scores double. It is free, with no money in or out.",
];

export default async function Home() {
  await connection(); // deadlines and tables depend on the time of the request
  const player = await currentPlayer();
  const open = ensureRound(openRoundId());
  const latest = latestRound(open);
  const played = latest.id !== open.id ? latest : undefined;
  const before = played && played.status === "live" && played.id > 1 ? getRound(played.id - 1) : undefined;
  const entered = player ? squadOf(open.id, player.id) : undefined;

  return (
    <main className="mx-auto max-w-md lg:max-w-5xl">
      <header className="flex items-center justify-between py-4">
        <Logo />
        {player ? (
          <Link href="/me" className="flex min-h-11 items-center gap-2 rounded-full bg-raised pr-4 pl-1.5 text-[15px] font-semibold">
            {player.wallet ? <WalletAvatar address={player.wallet} size={30} /> : <span className="w-2" />}
            {player.nickname}
          </Link>
        ) : (
          <WalletConnect label="Connect" compact />
        )}
      </header>

      {/* One column on a phone; on a wide screen the week in play sits beside everything else. */}
      {player ? (
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
          <h1 className="sr-only">Your week on longball</h1>
          <div>{played && <YourWeek round={played} player={player} />}</div>
          <div>
            <OpenWeek round={open} player={player} delay={0.15} />
            {!entered && <SampleFive round={open} delay={0.2} />}
            <YourLeagues player={player} round={played ?? open} />
            {before && <LastResult round={before} player={player} />}
          </div>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
          <div>
            <Section className="mt-4">
              <h1 className="display text-[44px] lg:text-[60px]">
                Pick five.
                <br />
                <span className="text-volt">Beat your friends.</span>
              </h1>
              <ol className="mt-5 space-y-3">
                {RULES.map((rule, i) => (
                  <li key={rule} className="flex gap-3 text-[16px] leading-snug">
                    <span className="num w-4 shrink-0 font-semibold text-volt">{i + 1}</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ol>
            </Section>
            <OpenWeek round={open} player={null} delay={0.1} />
            <SampleFive round={open} delay={0.15} />
          </div>
          <div>{played && <Leader round={played} />}</div>
        </div>
      )}

      <footer className="mt-12 text-[13px] text-soft">
        A game, not advice. Points and places are longball&apos;s own, from where each pick finished in its list. {ATTRIBUTION}.
      </footer>
    </main>
  );
}

/** The week in play, or just finished: your points, the week as a chart, and where your five stand. */
async function YourWeek({ round, player }: { round: Round; player: Player }) {
  const { list, points } = await table(round);
  const i = list.findIndex((s) => s.player_id === player.id);
  if (i < 0 || !points) return <Leader round={round} />;
  return (
    <Section className="mt-2">
      {round.status === "live" && <LiveRefresh />}
      <Result round={round} squad={list[i]} points={points} assets={roundAssets(round.id)} place={i + 1} of={list.length} under={<Rivals round={round} player={player} />} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <ShareButton
          wide
          url={`/s/${list[i].id}`}
          title="My longball week"
          text={`I'm ${ordinal(i + 1)} of ${list.length} in week ${round.id} on longball. Think you can call the week better?`}
          label="Share"
        />
        <Link href={`/week/${round.id}`} className={`w-full ${button.secondary}`}>
          Full table
        </Link>
      </div>
    </Section>
  );
}

/** For a visitor: the real leader of the week in play, so the first screen shows the game, not a promise of it. */
async function Leader({ round }: { round: Round }) {
  const { list, points } = await table(round);
  if (!list.length || !points) return null;
  return (
    <Section delay={0.25} className="mt-10 lg:mt-4">
      <Result round={round} squad={list[0]} points={points} assets={roundAssets(round.id)} place={1} of={list.length} who={list[0].nickname} />
      <h2 className="mt-8 text-[22px] font-semibold">Top five</h2>
      <ol className="mt-2">
        {list.slice(0, 5).map((s, i) => (
          <li key={s.id} className="grid min-h-14 grid-cols-[1.75rem_1fr_auto] items-center gap-2 border-t border-line first:border-t-0">
            <span className="num text-[15px] text-soft">{i + 1}</span>
            <span className="text-[16px] font-semibold">{s.nickname}</span>
            <span className="num text-[17px] font-semibold">{s.total?.toFixed(1)}</span>
          </li>
        ))}
      </ol>
      <Link href={`/week/${round.id}`} className={`mt-4 w-full ${button.secondary}`}>
        All {list.length} squads and every pick
      </Link>
    </Section>
  );
}

function countdown(until: number) {
  const left = Math.max(0, until - Math.floor(Date.now() / 1000));
  const d = Math.floor(left / 86_400);
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  return d ? `${d}d ${h}h` : `${h}h ${m}m`;
}

/** The week taking picks: the time to the deadline, and your five or the button to pick them. */
function OpenWeek({ round, player, delay }: { round: Round; player: Player | null; delay: number }) {
  const assets = roundAssets(round.id);
  const entered = squads(round.id);
  const mine = player ? entered.find((s) => s.player_id === player.id) : undefined;
  return (
    <Section delay={delay} className="mt-10 lg:mt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-semibold">Week {round.id}</h2>
        <p className="num text-[15px] text-soft">Closes in {countdown(round.starts_at)}</p>
      </div>
      <p className="text-[14px] text-soft">Picks close Sunday 18:00, Lagos time{round.id > 1 ? `, the moment week ${round.id - 1} ends` : ""}.</p>

      {mine ? (
        <>
          <ul className="mt-4 flex justify-between">
            {SLOTS.filter((slot) => mine.picks[slot]).map((slot) => {
              const a = assets.find((x) => x.slot === slot && x.key === mine.picks[slot]);
              return (
                <li key={slot} className="flex w-[19%] flex-col items-center gap-1 text-center">
                  <Coin src={a?.image} name={a?.name ?? slot} size={44} ring={mine.captain === slot ? "captain" : mine.vice === slot ? "vice" : undefined} solana={slot === "sol" || slot === "new"} />
                  <span className="mono mt-0.5 w-full truncate text-[12px] font-semibold">${a?.symbol}</span>
                  <Change value={a?.change_7d} className="text-[12px]" />
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[14px] text-soft">
            {mine.carried ? "Kept from last week. " : ""}Hidden from other players until the deadline.
            {mine.chip ? ` ${mine.chip === "triple" ? "Triple captain" : "Shield"} played.` : ""}
          </p>
          <Link href="/pick" className={`mt-4 w-full ${button.secondary}`}>
            Change your five
          </Link>
          {/* Right after entering is when a reminder for next week makes sense; it disappears once it is on. */}
          <Reminders publicKey={pushKey} compact />
        </>
      ) : assets.length ? (
        <Link href="/pick" className={`mt-4 ${button.primary}`}>
          Pick your five
        </Link>
      ) : (
        <p className="mt-4 text-[15px]">This week&apos;s lists are being prepared. Check back in a few minutes.</p>
      )}
      <p className="mt-3 text-[14px] text-soft">
        {entered.length ? `${entered.length} in so far: ${entered.slice(0, 6).map((s) => s.nickname).join(", ")}${entered.length > 6 ? " and more" : ""}` : "Nobody in yet."}
      </p>
    </Section>
  );
}

function YourLeagues({ player, round }: { player: Player; round: Round }) {
  const leagues = leaguesOf(player.id);
  return (
    <Section delay={0.3} className="mt-10">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[22px] font-semibold">Leagues</h2>
        <Link href="/leagues" className="flex min-h-11 items-center text-[15px] font-semibold text-volt">
          All
        </Link>
      </div>
      {leagues.length === 0 && <p className="text-[15px] text-soft">Play your friends: start a league and send them the link.</p>}
      <ul className="mt-1">
        {leagues.slice(0, 4).map((l) => (
          <li key={l.id}>
            <Link href={`/l/${l.code}`} className="lift -mx-4 flex min-h-16 items-center justify-between gap-3 border-t border-line px-4 py-2">
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-semibold">{l.name}</span>
                <span className="block text-[13px] text-soft">{FORMAT[l.rules.format]}</span>
              </span>
              <span className="num shrink-0 text-[15px] font-semibold">{leagueStanding(l, round, player.id)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/leagues/new" className={`mt-3 w-full ${button.secondary}`}>
        Start a league
      </Link>
    </Section>
  );
}

async function LastResult({ round, player }: { round: Round; player: Player }) {
  const { list } = await table(round);
  const i = list.findIndex((s) => s.player_id === player.id);
  const mine = list[i];
  return (
    <Section delay={0.4} className="mt-8">
      <Link href={`/week/${round.id}`} className="lift -mx-4 flex min-h-16 items-center justify-between gap-3 border-y border-line px-4">
        <span>
          <span className="block text-[16px] font-semibold">Week {round.id}, final</span>
          <span className="block text-[13px] text-soft">{i >= 0 ? `You finished ${ordinal(i + 1)} of ${list.length}` : `${list.length} squads`}</span>
        </span>
        {mine?.total != null && <Count value={mine.total} className="display text-[26px]" />}
      </Link>
    </Section>
  );
}

/**
 * The scoring rule on this week's real lists, before anyone has played: the best pick in each list over the last
 * 7 days, what each would have scored, and the total. One look shows that place in a list is what counts.
 */
function SampleFive({ round, delay }: { round: Round; delay: number }) {
  const sample = sampleFive(round);
  if (!sample) return null;
  return (
    <Section delay={delay} className="mt-10">
      <h2 className="text-[22px] font-semibold">The best five of the last 7 days</h2>
      <p className="text-[14px] text-soft">Had the last 7 days been a week of longball.</p>
      <ul className="mt-2">
        {sample.best.map((p) => (
          <li key={p.slot} className="flex min-h-16 items-center gap-3 border-t border-line first:border-t-0">
            <Coin src={p.image} name={p.name} size={36} ring={p.captain ? "captain" : undefined} solana={p.slot === "sol" || p.slot === "new"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">
                {p.name}
                {p.captain && <span className="ml-1.5 text-volt">×2</span>}
              </span>
              <span className="block truncate text-[13px] text-soft">
                First of {p.size} {PLURAL[p.slot]}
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
      <p className="mt-2 border-t border-line pt-3 text-[15px]">
        That five would have scored <span className="font-semibold">{sample.bestTotal} points</span>, with a top scorer as captain.
      </p>
    </Section>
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
