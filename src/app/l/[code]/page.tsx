import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { InviteLink, JoinButton } from "@/components/forms";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { WeekState } from "@/components/result";
import { Section, WalletMark, button } from "@/components/ui";
import { getLeague, leagueFixtures, leagueTable, members, type Row } from "@/lib/leagues";
import { ensureRound, getRound, openRoundId } from "@/lib/rounds";
import type { Rules } from "@/lib/scoring";
import { currentPlayer } from "@/lib/session";
import { latestRound } from "@/lib/views";

const FORMAT = { classic: "Classic", h2h: "Head to head", survivor: "Survivor" } as const;

function rulesLine(r: Rules) {
  const parts = [
    r.captain === "double" ? "captain ×2" : r.captain === "confidence" ? "picks ranked ×5 to ×1" : "no captain",
    r.vice === "fallback" ? "vice-captain covers a missing price" : r.vice === "half" ? "vice-captain ×1.5" : null,
    r.chips ? "chips count" : "no chips",
    r.differential ? "+2 for rare winners" : null,
    r.format === "h2h" && r.median ? "everyone also plays the middle score" : null,
    r.format === "survivor" ? `${r.lives} ${r.lives === 1 ? "life" : "lives"}, captain in the top half, no pick captained twice` : null,
  ];
  return parts.filter(Boolean).join(", ");
}

export default async function LeaguePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ week?: string }> }) {
  await connection();
  const league = getLeague((await params).code);
  if (!league) notFound();
  const player = await currentPlayer();
  const roster = members(league.id);
  const isMember = player ? roster.some((m) => m.player_id === player.id) : false;
  const wanted = Number((await searchParams).week);
  const newest = latestRound(ensureRound(openRoundId()));
  const round = (wanted && getRound(wanted)) || newest;
  const started = round.status !== "open" && round.id >= league.start_round;
  const rows = started ? leagueTable(league, round) : [];
  const games = started ? leagueFixtures(league, round) : [];
  const h = await headers();
  const url = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}/l/${league.code}`;
  const closedSurvivor = league.rules.format === "survivor" && (getRound(league.start_round)?.status ?? "open") !== "open";

  return (
    <main className="mx-auto max-w-md">
      <header className="py-4">
        <Link href="/" aria-label="longball home">
          <Logo />
        </Link>
      </header>

      <Section className="mt-0">
        <p className="text-[14px] font-semibold text-volt">{FORMAT[league.rules.format]}</p>
        <h1 className="display mt-1 text-[44px]">{league.name}</h1>
        <p className="mt-1 text-[15px] text-soft">
          {roster.length} {roster.length === 1 ? "player" : "players"}, from week {league.start_round}
        </p>
        <div className="mt-4">
          {isMember ? (
            <InviteLink url={url} name={league.name} />
          ) : closedSurvivor ? (
            <p className="card p-4 text-[15px]">This survivor league has started, so nobody new can join.</p>
          ) : player ? (
            <JoinButton code={league.code} name={league.name} />
          ) : (
            <Link href={`/pick?join=${league.code}`} className={button.primary}>
              Pick your five to join
            </Link>
          )}
        </div>
      </Section>

      <Section delay={0.12} className="mt-10">
        <div>
          <div className="flex items-center justify-between gap-3">
            {started ? <WeekState round={round} /> : <p className="text-[14px] text-soft">Starts at the week {league.start_round} deadline</p>}
            <span className="flex gap-1">
              {round.id > league.start_round && (
                <Link
                  href={`/l/${league.code}?week=${round.id - 1}`}
                  aria-label="Earlier week"
                  className="flex size-11 items-center justify-center rounded-full bg-raised"
                >
                  <Icon name="left" size={18} />
                </Link>
              )}
              {round.id < newest.id && (
                <Link
                  href={`/l/${league.code}?week=${round.id + 1}`}
                  aria-label="Later week"
                  className="flex size-11 items-center justify-center rounded-full bg-raised"
                >
                  <Icon name="right" size={18} />
                </Link>
              )}
            </span>
          </div>
          {started ? (
            <Table rows={rows} format={league.rules.format} me={player?.id} />
          ) : (
            <ul className="mt-2">
              {roster.map((m) => (
                <li key={m.player_id} className="flex min-h-12 items-center border-t border-line text-[16px] font-semibold">
                  {m.nickname}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      {games.length > 0 && (
        <Section delay={0.22} className="mt-10">
          <div>
            <h2 className="text-[22px] font-semibold">This week&apos;s matches</h2>
            <ul className="mt-1">
              {games.map((g) => {
                const homeWins = g.away != null && (g.home_points ?? 0) > (g.away_points ?? 0);
                const awayWins = g.away != null && (g.away_points ?? 0) > (g.home_points ?? 0);
                return (
                  <li key={g.home} className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-line py-2 first:border-t-0">
                    <span className={`truncate text-[16px] ${homeWins ? "font-bold" : "text-soft"}`}>{g.home}</span>
                    <span className="num rounded-[10px] bg-raised px-2.5 py-1 text-[16px] font-semibold">
                      <span className={homeWins ? "text-volt" : ""}>{g.home_points?.toFixed(1) ?? "-"}</span>
                      {g.away && (
                        <>
                          <span className="px-1 text-soft">–</span>
                          <span className={awayWins ? "text-volt" : ""}>{g.away_points?.toFixed(1) ?? "-"}</span>
                        </>
                      )}
                    </span>
                    <span className={`truncate text-right ${awayWins ? "text-[16px] font-bold" : g.away ? "text-[16px] text-soft" : "text-[13px] text-soft"}`}>
                      {g.away ?? "plays the average"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </Section>
      )}

      <p className="mt-6 text-[13px] text-soft">
        Rules: {rulesLine(league.rules)}. Code {league.code}.
      </p>
    </main>
  );
}

function Table({ rows, format, me }: { rows: Row[]; format: Rules["format"]; me?: string }) {
  const grid = "-mx-4 grid grid-cols-[1.75rem_1fr_auto_3.25rem] items-center gap-x-3 px-4";
  return (
    <ol className="mt-2">
      <li className={`${grid} pb-1 text-[12px] text-soft`} aria-hidden="true">
        <span />
        <span />
        <span className="text-right">{format === "h2h" ? "W-D-L" : format === "survivor" ? "Lives" : "Week"}</span>
        <span className="text-right">{format === "h2h" ? "Pts" : "Total"}</span>
      </li>
      {rows.map((r, i) => {
        const out = r.alive === false;
        return (
          <li
            key={r.player_id}
            className={`${grid} min-h-14 border-t border-line py-2 ${r.player_id === me ? "bg-volt/10 shadow-[inset_3px_0_0_var(--color-volt)]" : ""} ${out ? "text-soft" : ""}`}
          >
            <span className={`num text-[14px] ${i < 3 && !out ? "font-bold" : "text-soft"}`}>{out ? "" : i + 1}</span>
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-semibold">
                {r.nickname}
                {r.player_id === me && <span className="sr-only"> (you)</span>}
                <WalletMark linked={r.wallet} />
              </span>
              {out && <span className="block text-[12px]">Out in week {r.out_round}</span>}
            </span>
            <span className="num text-right text-[15px]">
              {format === "h2h" ? `${r.won}-${r.drawn}-${r.lost}` : format === "survivor" ? (out ? 0 : r.lives_left) : (r.round?.toFixed(1) ?? "-")}
            </span>
            <span className="num text-right text-[17px] font-semibold">{format === "h2h" ? r.match_points : r.season.toFixed(1)}</span>
          </li>
        );
      })}
    </ol>
  );
}
