import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Countdown } from "@/components/countdown";
import { InviteLink, JoinButton, ShareButton } from "@/components/forms";
import { Icon } from "@/components/icons";
import { LiveRefresh } from "@/components/live";
import { Race } from "@/components/race";
import { Tabs } from "@/components/tabs";
import { Panel, Section, WalletMark, button, title } from "@/components/ui";
import { now } from "@/lib/db";
import { getLeague, leagueFixtures, leagueTable, members, type Row } from "@/lib/leagues";
import { ensureRound, getRound, openRoundId, squads } from "@/lib/rounds";
import type { Rules } from "@/lib/scoring";
import { currentPlayer } from "@/lib/session";
import { latestRound, raceOf } from "@/lib/views";

const FORMAT = { classic: "Classic", h2h: "Head to head", survivor: "Survivor" } as const;

/** The league's rules, one short line each. */
function rules(r: Rules) {
  return [
    r.captain === "double" ? "Captain ×2" : r.captain === "confidence" ? "Picks ranked ×5 to ×1" : "No captain",
    r.vice === "fallback" ? "Backup captain covers a missing price" : r.vice === "half" ? "Backup captain ×1.5" : null,
    r.chips ? "Boosts count" : "No boosts",
    r.differential ? "+2 for rare winners" : null,
    r.format === "h2h" && r.median ? "Everyone also plays the middle score" : null,
    ...(r.format === "survivor" ? [`${r.lives} ${r.lives === 1 ? "life" : "lives"}`, "Captain below the top half costs a life", "Reused captain costs a life"] : []),
  ].filter((x): x is string => Boolean(x));
}

/** The words a chat or feed shows beside the invite card. */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const league = getLeague((await params).code);
  if (!league) return {};
  const owner = members(league.id).find((m) => m.player_id === league.owner_id)?.nickname;
  const title = owner ? `Join ${owner}'s league: ${league.name}` : `Join ${league.name} on circe`;
  const description = "A fantasy league for the markets. Pick five from coins, stocks and gold, captain one, and beat your friends every week. Free.";
  return { title, description, openGraph: { title, description, siteName: "circe", type: "website" } };
}

export default async function LeaguePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ week?: string; joined?: string }> }) {
  await connection();
  const league = getLeague((await params).code);
  if (!league) notFound();
  const player = await currentPlayer();
  const roster = members(league.id);
  const isMember = player ? roster.some((m) => m.player_id === player.id) : false;
  const query = await searchParams;
  const wanted = Number(query.week);
  const newest = latestRound(ensureRound(openRoundId()));
  const round = (wanted && getRound(wanted)) || newest;
  const started = round.status !== "open" && round.id >= league.start_round;
  const rows = started ? leagueTable(league, round) : [];
  const games = started ? leagueFixtures(league, round) : [];
  // The league's own race: its members' squads, scored by its rules, each line ending on the week's score in the table.
  const entered = started
    ? squads(round.id).flatMap((s) => {
        const row = rows.find((r) => r.player_id === s.player_id);
        return row ? [{ ...s, total: row.round }] : [];
      })
    : [];
  const field = entered.length > 1 ? raceOf(round, entered, entered.find((s) => s.player_id === player?.id)?.id, "You", league.rules) : null;
  const h = await headers();
  const url = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}/l/${league.code}`;
  const closedSurvivor = league.rules.format === "survivor" && (getRound(league.start_round)?.status ?? "open") !== "open";

  // Straight after joining, the page says so once, with the first week that will count.
  const joined = query.joined === "1" && isMember;
  const firstWeek = roster.find((m) => m.player_id === player?.id)?.joined_round ?? league.start_round;

  const earlier = round.id > league.start_round ? round.id - 1 : null;
  const later = round.id < newest.id ? round.id + 1 : null;
  const facts = [
    ["Format", FORMAT[league.rules.format]],
    ...(league.rules.seeker ? ([["Who can join", "Seeker owners only"]] as const) : []),
    ["Players", roster.length],
    ["First week", `Week ${league.start_round}`],
    ["Code", <span key="code" className="mono">{league.code}</span>],
  ] as const;

  return (
    <main>
      {round.status === "live" && <LiveRefresh seconds={60} />}

      {/*
        Phones: the name, then the table; someone who can still join sees how before the table.
        Wide screens keep the heading and tabs on the left and put the league's details in a rail beside them.
      */}
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-10">
        <Section className="lg:col-start-1 lg:row-start-1 lg:mt-0">
          <h1 className={title}>{league.name}</h1>
          {joined && (
            <p role="status" className="mt-2 flex items-center gap-2 text-[16px] font-semibold">
              <Icon name="check" size={18} className="text-volt" />
              Joined · playing from week {firstWeek}
            </p>
          )}
        </Section>

        <Panel
          delay={0.06}
          className={`${isMember ? "order-last mt-12" : "mt-6"} lg:sticky lg:top-24 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0`}
        >
          <dl className="text-[15px]">
            {facts.map(([term, value]) => (
              <div key={term} className="-mx-5 flex min-h-11 items-center justify-between gap-3 border-t border-line px-5 first:border-t-0">
                <dt className="text-soft">{term}</dt>
                <dd className="num font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4">
            {isMember && closedSurvivor ? (
              // Nobody can join a survivor league after its first deadline, so there is nothing to invite to: share the table.
              <ShareButton wide url={url} title={league.name} text={`${league.name} standings on circe`} label="Share standings" />
            ) : isMember ? (
              <InviteLink url={url} name={league.name} />
            ) : closedSurvivor ? (
              <p className="text-[15px] text-soft">Started. Closed to new players.</p>
            ) : player ? (
              <JoinButton code={league.code} name={league.name} />
            ) : (
              <Link href={`/pick?join=${league.code}`} className={button.primary}>
                Pick your five to join
              </Link>
            )}
          </div>
        </Panel>

        <Section delay={0.12} className="mt-8 lg:col-start-1 lg:row-start-2">
          <div className="flex items-center justify-between gap-4 lg:justify-start lg:gap-6">
            <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              {started ? (
                <>
                  <span className="text-[22px] font-semibold">Week {round.id}</span>
                  <span className="text-[15px] text-soft">
                    {round.status === "live" ? (
                      <>
                        Live · <Countdown until={round.ends_at} from={now()} /> left
                      </>
                    ) : (
                      "Final"
                    )}
                  </span>
                </>
              ) : (
                <span className="text-[22px] font-semibold">
                  Starts in <Countdown until={ensureRound(league.start_round).starts_at} from={now()} />
                </span>
              )}
            </h2>
            {(earlier || later) && (
              // One small two-way switch that keeps its shape; the way that leads nowhere is dimmed.
              <nav aria-label="Weeks" className="flex shrink-0 divide-x divide-line rounded-full border border-line">
                <WeekLink code={league.code} week={earlier} label="Earlier week" icon="left" />
                <WeekLink code={league.code} week={later} label="Later week" icon="right" />
              </nav>
            )}
          </div>
          {field && <Race round={round} x={field.x} runners={field.runners} className="@container mt-5" />}
          <Tabs
            // A new set of tabs starts on the first one, so a tab that went away never leaves an empty panel.
            key={games.length ? "matches" : "no-matches"}
            label="League sections"
            className="mt-4"
            tabs={[
              {
                id: "table",
                label: started ? "Table" : "Players",
                panel: started ? (
                  <Table rows={rows} format={league.rules.format} me={player?.id} week={round.id} />
                ) : (
                  <ul>
                    {roster.map((m) => (
                      <li key={m.player_id} className="flex min-h-12 items-center border-t border-line text-[16px] font-semibold">
                        {m.nickname}
                      </li>
                    ))}
                  </ul>
                ),
              },
              ...(games.length ? [{ id: "matches", label: "Matches", panel: <Matches games={games} /> }] : []),
              {
                id: "rules",
                label: "Rules",
                panel: (
                  <ul className="space-y-2 pt-2 text-[15px]">
                    {rules(league.rules).map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                ),
              },
            ]}
          />
        </Section>
      </div>
    </main>
  );
}

/** One side of the week switch: 36px to see, 44px to tap. */
function WeekLink({ code, week, label, icon }: { code: string; week: number | null; label: string; icon: "left" | "right" }) {
  const box = "relative flex h-9 w-11 items-center justify-center first:rounded-l-full last:rounded-r-full after:absolute after:-inset-y-1 after:inset-x-0";
  if (!week)
    return (
      <span aria-hidden="true" className={`${box} text-soft/40`}>
        <Icon name={icon} size={16} />
      </span>
    );
  return (
    <Link href={`/l/${code}?week=${week}`} aria-label={label} className={`${box} transition-colors hover:bg-raised`}>
      <Icon name={icon} size={16} />
    </Link>
  );
}

/** This week's head-to-head games, laid out like a fixture list: the names sit against the score. */
function Matches({ games }: { games: ReturnType<typeof leagueFixtures> }) {
  return (
    <ul>
      {games.map((g) => {
        const homeWins = g.away != null && (g.home_points ?? 0) > (g.away_points ?? 0);
        const awayWins = g.away != null && (g.away_points ?? 0) > (g.home_points ?? 0);
        return (
          <li key={g.home} className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-line py-2 first:border-t-0">
            <span className={`truncate text-end text-[16px] ${homeWins ? "font-bold" : "text-soft"}`}>{g.home}</span>
            <span className="num rounded-[10px] bg-raised px-2.5 py-1 text-[16px] font-semibold">
              <span className={homeWins ? "text-volt" : ""}>{g.home_points?.toFixed(1) ?? "-"}</span>
              {g.away && (
                <>
                  <span className="px-1 text-soft">–</span>
                  <span className={awayWins ? "text-volt" : ""}>{g.away_points?.toFixed(1) ?? "-"}</span>
                </>
              )}
            </span>
            <span className={`truncate ${awayWins ? "text-[16px] font-bold" : g.away ? "text-[16px] text-soft" : "text-[13px] text-soft"}`}>
              {g.away ?? "plays the average"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type Col = { head: string; cell: (r: Row, out: boolean) => ReactNode; wide?: boolean };

/**
 * The standings. A phone shows the format's own column and the total; a wide screen adds the week and the best week.
 * The widest screens give each number column a minimum width, so the numbers spread toward the names instead of bunching at the edge.
 */
function Table({ rows, format, me, week }: { rows: Row[]; format: Rules["format"]; me?: string; week: number }) {
  const cols: Col[] = [
    ...(format === "h2h" ? [{ head: "W-D-L", cell: (r: Row) => `${r.won}-${r.drawn}-${r.lost}` }] : []),
    ...(format === "survivor" ? [{ head: "Lives", cell: (r: Row, out: boolean) => (out ? 0 : r.lives_left) }] : []),
    { head: "Week", cell: (r) => r.round?.toFixed(1) ?? "-", wide: format !== "classic" },
    { head: "Best week", cell: (r) => r.best?.toFixed(1) ?? "-", wide: true },
    format === "h2h" ? { head: "Pts", cell: (r) => r.match_points } : { head: "Total", cell: (r) => r.season.toFixed(1) },
  ];
  const last = cols.length - 1;
  const at = (c: Col) => (c.wide ? "hidden lg:table-cell" : "");
  return (
    <table className="-mx-4 w-[calc(100%+2rem)]">
      <caption className="sr-only">Standings, week {week}</caption>
      <thead>
        <tr className="text-[12px] text-soft lg:text-[13px]">
          <th scope="col" className="pr-3 pb-1 pl-4 text-left font-normal">
            <span className="sr-only">Place</span>
          </th>
          <th scope="col" className="pb-1 text-left font-normal">
            <span className="sr-only">Player</span>
          </th>
          {cols.map((c, i) => (
            <th key={c.head} scope="col" className={`pb-1 pl-3 text-right font-normal whitespace-nowrap lg:pl-8 ${i === last ? "pr-4" : ""} ${at(c)}`}>
              <span className="inline-block xl:min-w-24">{c.head}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const out = r.alive === false;
          const mine = r.player_id === me;
          return (
            <tr key={r.player_id} className={`border-t border-line ${mine ? "bg-volt/10" : ""} ${out ? "text-soft" : ""}`}>
              <td className={`num h-14 pr-3 pl-4 text-[14px] ${mine ? "shadow-[inset_3px_0_0_var(--color-volt)]" : ""} ${i < 3 && !out ? "font-bold" : "text-soft"}`}>
                <span className="inline-block w-5">{out ? "" : i + 1}</span>
              </td>
              {/* max-w-0 with w-full: the name takes the spare width and truncates instead of pushing the numbers off.
                  On a wide screen the name keeps about a third and the number columns share the rest, so the table
                  spreads out instead of leaving a gap after the name. */}
              <td className="w-full max-w-0 py-2 xl:w-[36%]">
                <span className="block truncate text-[16px] font-semibold">
                  {r.nickname}
                  {mine && <span className="sr-only"> (you)</span>}
                  <WalletMark linked={r.wallet} />
                </span>
                {out && <span className="block text-[12px]">Out in week {r.out_round}</span>}
              </td>
              {cols.map((c, j) => (
                <td key={c.head} className={`num pl-3 text-right whitespace-nowrap lg:pl-8 ${j === last ? "pr-4 text-[17px] font-semibold" : "text-[15px]"} ${at(c)}`}>
                  {c.cell(r, out)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
