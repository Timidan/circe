import { randomBytes, randomInt } from "node:crypto";
import { MAX_LEAGUES_PER_PLAYER, MAX_LEAGUE_MEMBERS, firstRoundOf, seasonOf } from "./config.ts";
import { UserError, db, now, tx } from "./db.ts";
import { ensureRound, openRoundId, shares, squads, standing, type Points, type Round, type Squad } from "./rounds.ts";
import { fixtures, matchPoints, median, parseRules, squadScore, survives, type Rules } from "./scoring.ts";
import { assertSeeker } from "./seeker.ts";

// Private leagues. A player picks one squad a week; each league scores that squad under its own rules.

export type League = { id: string; code: string; name: string; owner_id: string; rules: Rules; start_round: number; created_at: number };
export type Member = { player_id: string; nickname: string; wallet: string | null; joined_round: number };

type LeagueRow = Omit<League, "rules"> & { rules: string };
const toLeague = (r: LeagueRow): League => ({ ...r, rules: parseRules(JSON.parse(r.rules)) });

// No 0/O or 1/I, so a code read aloud or typed from a screenshot survives.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export function cleanLeagueName(raw: unknown): string {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 30) throw new UserError("Give the league a name of 2 to 30 characters.");
  return name;
}

export function getLeague(code: string): League | undefined {
  const row = db().prepare("SELECT * FROM leagues WHERE code = ?").get(String(code).toUpperCase()) as unknown as LeagueRow | undefined;
  return row && toLeague(row);
}

export const members = (leagueId: string) =>
  db()
    .prepare("SELECT m.player_id, p.nickname, p.wallet, m.joined_round FROM league_members m JOIN players p ON p.id = m.player_id WHERE m.league_id = ? ORDER BY m.joined_at, m.player_id")
    .all(leagueId) as unknown as Member[];

export function leaguesOf(playerId: string): League[] {
  const rows = db()
    .prepare("SELECT l.* FROM leagues l JOIN league_members m ON m.league_id = l.id WHERE m.player_id = ? ORDER BY m.joined_at")
    .all(playerId) as unknown as LeagueRow[];
  return rows.map(toLeague);
}

/** Start a league. It counts from the round that is open now, and its owner is its first member. */
export function createLeague(ownerId: string, name: unknown, rules: unknown): League {
  const clean = cleanLeagueName(name);
  if (parseRules(rules).seeker) assertSeeker(ownerId);
  return tx(() => {
    if (leaguesOf(ownerId).length >= MAX_LEAGUES_PER_PLAYER) throw new UserError(`You can be in at most ${MAX_LEAGUES_PER_PLAYER} leagues.`);
    const d = db();
    let code = newCode();
    while (d.prepare("SELECT 1 FROM leagues WHERE code = ?").get(code)) code = newCode();
    const id = randomBytes(8).toString("hex");
    const start = openRoundId();
    d.prepare("INSERT INTO leagues (id, code, name, owner_id, rules, start_round, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, code, clean, ownerId, JSON.stringify(parseRules(rules)), start, now());
    d.prepare("INSERT INTO league_members (league_id, player_id, joined_round, joined_at) VALUES (?, ?, ?, ?)").run(id, ownerId, start, now());
    return getLeague(code)!;
  });
}

/** Join by code. Joining twice is harmless. */
export function joinLeague(code: string, playerId: string): League {
  return tx(() => {
    const league = getLeague(code);
    if (!league) throw new UserError("No league has that code.", 404);
    const d = db();
    if (d.prepare("SELECT 1 FROM league_members WHERE league_id = ? AND player_id = ?").get(league.id, playerId)) return league;
    if (league.rules.seeker) assertSeeker(playerId);
    if (members(league.id).length >= MAX_LEAGUE_MEMBERS) throw new UserError(`This league is full (${MAX_LEAGUE_MEMBERS} players).`);
    if (leaguesOf(playerId).length >= MAX_LEAGUES_PER_PLAYER) throw new UserError(`You can be in at most ${MAX_LEAGUES_PER_PLAYER} leagues.`);
    // A survivor league is decided by who has not yet gone out, so nobody can come in after its first deadline.
    // Judged by the clock, not the round's status: the status only changes when the engine next runs.
    if (league.rules.format === "survivor" && now() >= ensureRound(league.start_round).starts_at) throw new UserError("This survivor league has already started.");
    d.prepare("INSERT INTO league_members (league_id, player_id, joined_round, joined_at) VALUES (?, ?, ?, ?)").run(league.id, playerId, openRoundId(), now());
    return league;
  });
}

export const allLeagues = () => (db().prepare("SELECT * FROM leagues").all() as unknown as LeagueRow[]).map(toLeague);

/** At a deadline, pair up the members of every head-to-head league for the round that just locked. */
export function drawFixtures(roundId: number) {
  const insert = db().prepare("INSERT OR IGNORE INTO fixtures (league_id, round_id, home_id, away_id) VALUES (?, ?, ?, ?)");
  tx(() => {
    for (const league of allLeagues()) {
      if (league.rules.format !== "h2h" || roundId < league.start_round) continue;
      // Only members who joined before this round's deadline. A later joiner starts next round, and scoring leaves them out too.
      const ids = members(league.id).filter((m) => m.joined_round <= roundId).map((m) => m.player_id);
      for (const [home, away] of fixtures(ids, roundId - league.start_round)) insert.run(league.id, roundId, home, away);
    }
  });
}

/** Each member's total for one round under the league's own rules. A member with no squad scores nothing. */
function totals(league: League, roster: Member[], entered: Squad[], points: Points) {
  const mine = roster.map((m) => entered.find((s) => s.player_id === m.player_id));
  const share = shares(mine.filter((s): s is Squad => !!s));
  return new Map(roster.map((m, i) => [m.player_id, { squad: mine[i], total: mine[i] ? squadScore(mine[i]!, points, league.rules, share).total : 0 }]));
}

/** The rounds, oldest first, in which a survivor failed. A player is out once these number as many as the league's lives. */
const failures = (leagueId: string, playerId: string, before: number) =>
  (db().prepare("SELECT round_id FROM league_scores WHERE league_id = ? AND player_id = ? AND survived = 0 AND round_id < ? ORDER BY round_id").all(leagueId, playerId, before) as { round_id: number }[]).map((r) => r.round_id);

/** When a round is settled, write every league's results for it: totals, match results and survivor outcomes. */
export function scoreLeagues(roundId: number, points: Points) {
  const entered = squads(roundId);
  const d = db();
  const write = d.prepare(
    `INSERT OR REPLACE INTO league_scores (league_id, round_id, player_id, points, opponent_id, opponent_points, match_points, median_points, captain_key, survived)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  tx(() => {
    for (const league of allLeagues()) {
      if (roundId < league.start_round) continue;
      const roster = members(league.id).filter((m) => m.joined_round <= roundId);
      if (!roster.length) continue;
      const scored = totals(league, roster, entered, points);
      const all = roster.map((m) => scored.get(m.player_id)!.total);
      const average = Math.round((all.reduce((sum, x) => sum + x, 0) / all.length) * 10) / 10;
      const middle = median(all);
      const games = league.rules.format === "h2h"
        ? (d.prepare("SELECT home_id, away_id FROM fixtures WHERE league_id = ? AND round_id = ?").all(league.id, roundId) as { home_id: string; away_id: string | null }[])
        : [];
      const opponent = new Map<string, string | null>();
      for (const g of games) {
        opponent.set(g.home_id, g.away_id);
        if (g.away_id) opponent.set(g.away_id, g.home_id);
      }
      for (const m of roster) {
        const { squad, total } = scored.get(m.player_id)!;
        let opp: string | null = null, oppPoints: number | null = null, match: number | null = null, extra: number | null = null, survived: number | null = null;
        if (opponent.has(m.player_id)) {
          opp = opponent.get(m.player_id)!;
          // A bye is played against the league's average for the round, as Fantasy Premier League does.
          oppPoints = opp ? (scored.get(opp)?.total ?? 0) : average;
          match = matchPoints(total, oppPoints);
          // A second result against the league's median, as Sleeper does, so a high score against the top scorer still earns something.
          if (league.rules.median) extra = matchPoints(total, middle);
        }
        const captainKey = squad ? (squad.picks[squad.captain] ?? null) : null;
        if (league.rules.format === "survivor") {
          if (failures(league.id, m.player_id, roundId).length >= league.rules.lives) continue; // already out: nothing more to record
          const reused = captainKey != null && d
            .prepare("SELECT 1 FROM league_scores WHERE league_id = ? AND player_id = ? AND round_id < ? AND captain_key = ?")
            .get(league.id, m.player_id, roundId, captainKey);
          survived = squad && !reused && survives(squad, points) ? 1 : 0;
        }
        write.run(league.id, roundId, m.player_id, total, opp, oppPoints, match, extra, captainKey, survived);
      }
    }
  });
}

export type Row = {
  player_id: string; nickname: string; wallet: string | null; round: number | null; season: number; played: number;
  best: number | null;
  won?: number; drawn?: number; lost?: number; match_points?: number;
  alive?: boolean; lives_left?: number; out_round?: number | null; used?: string[];
};

/**
 * A league's table as of `round`: this round's points (live if the round is live), and the season so far.
 * Order: head-to-head by match points then points scored; survivor by who is still in; classic by season points.
 */
export function leagueTable(league: League, round: Round): Row[] {
  const d = db();
  const first = Math.max(league.start_round, firstRoundOf(seasonOf(round.id)));
  const roster = members(league.id);
  const points = standing(round);
  // Someone who joined after this round's deadline starts counting next round, exactly as the result will record it.
  const live = round.status === "live" && points ? totals(league, roster.filter((m) => m.joined_round <= round.id), squads(round.id), points) : null;
  const rows = roster.map((m): Row => {
    const past = d
      .prepare("SELECT round_id, points, match_points, median_points, survived, captain_key FROM league_scores WHERE league_id = ? AND player_id = ? AND round_id >= ? AND round_id <= ? ORDER BY round_id")
      .all(league.id, m.player_id, league.rules.format === "survivor" ? league.start_round : first, round.id) as
      { round_id: number; points: number; match_points: number | null; median_points: number | null; survived: number | null; captain_key: string | null }[];
    const thisRound = past.find((p) => p.round_id === round.id)?.points ?? live?.get(m.player_id)?.total ?? null;
    const row: Row = {
      player_id: m.player_id, nickname: m.nickname, wallet: m.wallet, round: thisRound, played: past.length, best: past.length ? Math.max(...past.map((p) => p.points)) : null,
      season: Math.round((past.reduce((s, p) => s + p.points, 0) + (live ? (live.get(m.player_id)?.total ?? 0) : 0)) * 10) / 10,
    };
    if (league.rules.format === "h2h") {
      row.won = past.filter((p) => p.match_points === 3).length;
      row.drawn = past.filter((p) => p.match_points === 1).length;
      row.lost = past.filter((p) => p.match_points === 0).length;
      row.match_points = past.reduce((s, p) => s + (p.match_points ?? 0) + (p.median_points ?? 0), 0);
    }
    if (league.rules.format === "survivor") {
      const failed = past.filter((p) => p.survived === 0);
      row.lives_left = Math.max(0, league.rules.lives - failed.length);
      row.out_round = failed.length >= league.rules.lives ? failed[league.rules.lives - 1].round_id : null;
      row.alive = row.out_round == null;
      row.used = past.filter((p) => p.captain_key).map((p) => p.captain_key!);
    }
    return row;
  });
  const byJoin = new Map(roster.map((m, i) => [m.player_id, i]));
  return rows.sort((a, b) => {
    if (league.rules.format === "h2h" && a.match_points !== b.match_points) return b.match_points! - a.match_points!;
    if (league.rules.format === "survivor" && a.out_round !== b.out_round) return (b.out_round ?? Infinity) - (a.out_round ?? Infinity);
    if (league.rules.format === "survivor" && a.lives_left !== b.lives_left) return b.lives_left! - a.lives_left!;
    // Level on points: the better single week wins, then whoever joined first.
    return b.season - a.season || (b.best ?? 0) - (a.best ?? 0) || (b.round ?? 0) - (a.round ?? 0) || byJoin.get(a.player_id)! - byJoin.get(b.player_id)!;
  });
}

/** This round's pairings for a head-to-head league, with live or final points where they exist. */
export function leagueFixtures(league: League, round: Round) {
  if (league.rules.format !== "h2h") return [];
  const games = db().prepare("SELECT home_id, away_id FROM fixtures WHERE league_id = ? AND round_id = ?").all(league.id, round.id) as { home_id: string; away_id: string | null }[];
  const table = new Map(leagueTable(league, round).map((r) => [r.player_id, r]));
  return games.map((g) => ({
    home: table.get(g.home_id)?.nickname ?? "", home_points: table.get(g.home_id)?.round ?? null,
    away: g.away_id ? (table.get(g.away_id)?.nickname ?? "") : null, away_points: g.away_id ? (table.get(g.away_id)?.round ?? null) : null,
  }));
}
