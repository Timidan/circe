import Link from "next/link";
import { connection } from "next/server";
import { JoinForm } from "@/components/forms";
import { LiveRefresh } from "@/components/live";
import { Panel, Section, button, title } from "@/components/ui";
import { leaguesOf, members } from "@/lib/leagues";
import { ensureRound, openRoundId } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";
import { latestRound, leagueStanding } from "@/lib/views";

const FORMAT = { classic: "Classic", h2h: "Head to head", survivor: "Survivor" } as const;
// One row's columns: the name, then format, players and place beside it on a wide screen.
const COLS = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 xl:grid-cols-[minmax(0,1fr)_10rem_6rem_9rem] xl:gap-x-6";

export default async function Leagues() {
  await connection();
  const player = await currentPlayer();
  const round = latestRound(ensureRound(openRoundId()));
  const leagues = (player ? leaguesOf(player.id) : []).map((l) => {
    const count = members(l.id).length;
    const standing = leagueStanding(l, round, player!.id);
    // Not placed yet: leagueStanding falls back to the head count, which already has its own column.
    const place = standing === `${count} players` ? (l.start_round > round.id ? `From week ${l.start_round}` : "No place yet") : standing;
    return { ...l, count, place };
  });
  return (
    <main className="mx-auto max-w-md lg:max-w-none">
      {round.status === "live" && <LiveRefresh seconds={60} />}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
        <div>
          <Section className="mt-0 lg:mt-0">
            <h1 className={title}>Leagues</h1>
            <p className="mt-1 text-[15px] text-soft">Same five every week, scored against friends.</p>
          </Section>
          {player && (
            <Section delay={0.1} className="lg:mt-8">
              {leagues.length > 0 ? (
                <>
                  <div aria-hidden="true" className={`${COLS} hidden pb-2 text-[13px] text-soft xl:grid`}>
                    <span>League</span>
                    <span>Format</span>
                    <span className="text-right">Players</span>
                    <span className="text-right">Week {round.id} place</span>
                  </div>
                  <ul>
                    {leagues.map((l) => (
                      <li key={l.id}>
                        <Link href={`/l/${l.code}`} className={`${COLS} lift -mx-4 min-h-16 border-t border-line px-4 py-2`}>
                          <span className="min-w-0">
                            <span className="block truncate text-[17px] font-semibold">{l.name}</span>
                            <span className="block text-[13px] text-soft xl:hidden">
                              {FORMAT[l.rules.format]} · {l.count} {l.count === 1 ? "player" : "players"}
                            </span>
                          </span>
                          <span className="hidden text-[15px] text-soft xl:block">{FORMAT[l.rules.format]}</span>
                          <span className="num hidden text-right text-[15px] text-soft xl:block">
                            {l.count}
                            <span className="sr-only"> players</span>
                          </span>
                          <span className="num text-right text-[15px] font-semibold">{l.place}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="border-t border-line py-4 text-[15px] text-soft">No leagues yet. Start one or join with a code.</p>
              )}
            </Section>
          )}
        </div>

        {/* Start or join: one short window, so the rail can stay in view. */}
        <Panel delay={0.18} className={`${player ? "mt-12" : "mt-6"} lg:sticky lg:top-24 lg:mt-0`}>
          {player ? (
            <>
              <Link href="/leagues/new" className={button.primary}>
                Start a league
              </Link>
              <div className="-mx-5 mt-5 border-t border-line px-5 pt-4">
                <JoinForm />
              </div>
            </>
          ) : (
            <>
              <Link href="/pick" className={button.primary}>
                Pick your five first
              </Link>
              <p className="mt-3 text-center text-[14px] text-soft">Then start a league or join one.</p>
            </>
          )}
        </Panel>
      </div>
    </main>
  );
}
