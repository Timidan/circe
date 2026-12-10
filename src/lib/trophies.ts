import { firstRoundOf, seasonOf } from "./config.ts";
import { db, now } from "./db.ts";
import { allLeagues, leagueTable, members } from "./leagues.ts";
import { getRound } from "./rounds.ts";

// Rewards without money in: a trophy for topping a week or a season, across circe or in a league. A league week win
// also gives back a Captain ×3 (see `chipsLeft`). Awarded inside the settle, so a settle that fails leaves none behind.

/** A league needs this many players for its wins to count, so a league of one cannot collect them. */
const MIN_MEMBERS = 3;
/** And this many of them must have entered the week. */
const MIN_ENTERED = 2;
/** A week or season across circe needs this many players. */
const MIN_PLAYERS = 3;

type Scored = { player_id: string; points: number };

/** Write the trophies for a round that has just been settled: the week's, and the season's when it is the last week. */
export function awardTrophies(roundId: number) {
  const d = db();
  const add = d.prepare("INSERT OR IGNORE INTO trophies (player_id, round_id, league_id, kind, points, created_at) VALUES (?, ?, ?, ?, ?, ?)");
  // Everyone level on the top score shares it. Compared to one decimal, as points are shown.
  const crown = (rows: Scored[], leagueId: string, kind: "week" | "season") => {
    const top = Math.max(...rows.map((r) => Math.round(r.points * 10)));
    if (top > 0) for (const r of rows) if (Math.round(r.points * 10) === top) add.run(r.player_id, roundId, leagueId, kind, top / 10, now());
  };

  const week = d.prepare("SELECT player_id, points FROM squads WHERE round_id = ? AND points IS NOT NULL").all(roundId) as Scored[];
  if (week.length >= MIN_PLAYERS) crown(week, "", "week");
  // Each league's week, scored under its own rules. A member with no squad has a row but no captain.
  const leagues = d
    .prepare(
      `SELECT league_id FROM league_scores s WHERE round_id = ? GROUP BY league_id
       HAVING SUM(captain_key IS NOT NULL) >= ? AND (SELECT COUNT(*) FROM league_members m WHERE m.league_id = s.league_id) >= ?`,
    )
    .all(roundId, MIN_ENTERED, MIN_MEMBERS) as { league_id: string }[];
  for (const { league_id } of leagues) {
    crown(d.prepare("SELECT player_id, points FROM league_scores WHERE league_id = ? AND round_id = ?").all(league_id, roundId) as Scored[], league_id, "week");
  }

  // The season's last week: whoever tops each league's table by its own order, and the most points across circe.
  if (roundId !== firstRoundOf(seasonOf(roundId) + 1) - 1) return;
  const round = getRound(roundId)!;
  for (const league of allLeagues()) {
    const played = leagueTable(league, round).filter((r) => r.played > 0);
    if (members(league.id).length >= MIN_MEMBERS && played.length >= MIN_ENTERED) add.run(played[0].player_id, roundId, league.id, "season", played[0].season, now());
  }
  const season = d
    .prepare("SELECT player_id, SUM(points) AS points FROM squads WHERE round_id >= ? AND round_id <= ? AND points IS NOT NULL GROUP BY player_id")
    .all(firstRoundOf(seasonOf(roundId)), roundId) as Scored[];
  if (season.length >= MIN_PLAYERS) crown(season, "", "season");
}

export type Trophy = { round_id: number; league_id: string; league: string | null; kind: "week" | "season"; points: number; mint: string | null; tx: string | null };

/** A player's trophies, newest first. `league` is null for a win across all of circe. */
export const trophiesOf = (playerId: string) =>
  db()
    .prepare(
      `SELECT t.round_id, t.league_id, l.name AS league, t.kind, t.points, t.mint, t.tx FROM trophies t LEFT JOIN leagues l ON l.id = t.league_id
       WHERE t.player_id = ? ORDER BY t.round_id DESC, t.kind DESC, l.name`,
    )
    .all(playerId) as unknown as Trophy[];
