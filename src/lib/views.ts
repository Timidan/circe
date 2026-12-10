import { ROUNDS_PER_SEASON, firstRoundOf, seasonOf } from "./config.ts";
import { leagueFixtures, leagueTable, leaguesOf, members, type League } from "./leagues.ts";
import { ordinal } from "./time.ts";
import { db } from "./db.ts";
import { benchmark, dayMoves, getRound, race, roundAssets, squadById, standing, table, tieBreakActual, type Round, type Squad } from "./rounds.ts";
import { SLOTS, change, slotPoints, squadScore, type Rules } from "./scoring.ts";
import { SLOT_INFO } from "./slots.ts";
import { rpcUrl } from "./seal.ts";
import { trophiesOf } from "./trophies.ts";

// What each JSON route sends. One rule runs through all of it: nobody else's picks leave the server before the deadline.

/** At most `max` of a series' values, evenly spread and always ending on the last one: enough to draw a small chart. */
export function thin<T>(values: T[], max: number): T[] {
  if (values.length <= max) return values;
  const stride = (values.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => values[Math.round(i * stride)]);
}

export const roundView = (r: Round) => ({ id: r.id, season: seasonOf(r.id), deadline: r.starts_at, ends_at: r.ends_at, status: r.status });

/**
 * One squad's week as anyone may see it, for its share page and share image.
 * Null before the deadline: until then nobody else may see the picks.
 */
export async function squadResult(squadId: string) {
  const squad = squadById(squadId);
  const round = squad && getRound(squad.round_id);
  if (!squad || !round || round.status === "open") return null;
  const { list, points } = await table(round);
  const at = list.findIndex((s) => s.id === squad.id);
  if (at < 0 || !points) return null;
  return { round, squad: list[at], points, assets: roundAssets(round.id), place: at + 1, of: list.length, race: raceOf(round, list, squad.id, squad.nickname) };
}

/**
 * A table as a race: every squad's points through the week, each line ending on the score in the table. `mine` is the
 * squad drawn in the viewer's colour, named "You" unless the page is about someone else.
 */
export function raceOf(round: Round, list: (Squad & { total: number | null })[], mine?: string, mineName = "You", rules?: Rules) {
  const { x, lines } = race(round, list, list.map((s) => s.id), rules);
  return { x, runners: list.map((s) => ({ id: s.id, name: s.id === mine ? mineName : s.nickname, values: lines.get(s.id) ?? [], total: s.total, me: s.id === mine })) };
}

/** A player's own squad, as they entered it. */
export const ownSquad = (s: Squad) => ({
  id: s.id, round: s.round_id, picks: s.picks, captain: s.captain, vice: s.vice ?? null, ranking: s.ranking ?? null, chip: s.chip ?? null, guess: s.guess ?? null,
  carried: s.carried > 0, updated_at: s.updated_at,
});

/** The most recent round with a result or a live table; the open round when no deadline has passed yet. */
export function latestRound(open: Round): Round {
  const row = db().prepare("SELECT MAX(id) AS id FROM rounds WHERE status != 'open'").get() as { id: number | null };
  return (row.id && getRound(row.id)) || open;
}

/** A round as everyone may see it: names only while it is open; squads, places and the seal once it has locked. */
export async function roundDetail(round: Round, viewerId?: string) {
  const revealed = round.status !== "open";
  const { list } = await table(round);
  const assets = roundAssets(round.id);
  const points = standing(round);
  const entered = round.seal_count ?? list.length;
  const bench = benchmark(round);
  const day = round.status === "live" ? dayMoves(round.id) : {};
  return {
    round: roundView(round),
    table: list.map((s, i) => {
      // What each pick scored under circe's own rules, and which pick wore the armband in the end (the backup, when the captain had no price).
      const scored = revealed && points ? squadScore(s, points) : null;
      return {
        place: revealed ? i + 1 : null, nickname: s.nickname, total: s.total, carried: s.carried > 0,
        // The fingerprint is public after the deadline (it is in every proof), and with the total it rebuilds the results root.
        ...(revealed ? { squad_id: s.id, hash: s.hash, picks: s.picks, captain: s.captain, vice: s.vice ?? null, chip: s.chip ?? null, guess: s.guess ?? null } : {}),
        ...(scored ? { parts: scored.parts, armband: scored.captain } : {}),
        ...(revealed && viewerId && s.player_id === viewerId ? { you: true } : {}),
      };
    }),
    // A squad nobody entered, for comparison: the first asset on every list.
    benchmark: bench && points ? { name: "The favourites", picks: bench.picks, captain: bench.captain, total: squadScore(bench, points).total } : null,
    tie_break: revealed ? { question: "The largest coin's change over the week, in percent", actual: tieBreakActual(round) } : null,
    assets: revealed
      ? assets.map((a) => ({
          slot: a.slot, key: a.key, name: a.name, symbol: a.symbol, image: a.image,
          price_start: a.price_lock, price: round.status === "final" ? a.price_final : (a.price_now ?? a.price_lock),
          change: round.status === "final" ? a.change : change(a.price_lock, a.price_now ?? a.price_lock),
          points: points?.[a.slot]?.[a.key] ?? null, share: entered ? a.picked / entered : 0,
          // What moved today, for a player checking in mid-week. Live weeks only.
          change_24h: day[a.key] != null ? day[a.key] * 100 : null, // percent
        }))
      : [],
    winners: round.status === "final"
      ? Object.fromEntries(SLOTS.map((slot) => [slot, assets.filter((a) => a.slot === slot && a.points != null).sort((x, y) => y.points! - x.points!)[0]?.key ?? null]))
      : null,
    seal: revealed ? { root: round.seal_root, squads: round.seal_count, transaction: round.seal_tx, rpc: rpcUrl() } : null,
    // Final standings: one leaf per squad, sha256("<hash>:<total to one decimal>"), sorted before hashing, as entry leaves are.
    results_seal: round.status === "final" ? { root: round.results_root, squads: round.results_count, transaction: round.results_tx, rpc: rpcUrl() } : null,
  };
}

export function leagueDetail(league: League, round: Round, viewerId?: string) {
  const roster = members(league.id);
  return {
    league: { code: league.code, name: league.name, rules: league.rules, start_round: league.start_round, owner: roster.find((m) => m.player_id === league.owner_id)?.nickname ?? null },
    round: roundView(round),
    members: roster.length,
    joined: viewerId ? roster.some((m) => m.player_id === viewerId) : false,
    // Ids and wallet addresses stay on the server; other players learn only whether a wallet is linked.
    table: leagueTable(league, round).map(({ player_id, wallet, ...row }, i) => ({ place: i + 1, you: player_id === viewerId, wallet_linked: Boolean(wallet), ...row })),
    fixtures: leagueFixtures(league, round),
  };
}

/** A player's place in one league, in a few words: "3rd of 9", "In, 2 lives", or the size of a league not yet scored. */
export function leagueStanding(l: League, round: Round, playerId: string) {
  const rows = round.status === "open" ? [] : leagueTable(l, round);
  const at = rows.findIndex((r) => r.player_id === playerId);
  const me = rows[at];
  if (l.rules.format === "survivor" && me) return me.alive ? `In, ${me.lives_left} ${me.lives_left === 1 ? "life" : "lives"}` : `Out, week ${me.out_round}`;
  return at >= 0 && me?.played ? `${ordinal(at + 1)} of ${rows.length}` : `${members(l.id).length} players`;
}

export type SamplePick = { slot: (typeof SLOTS)[number]; list: string; size: number; name: string; symbol: string; image: string | null; moved: number; points: number; captain: boolean };

/**
 * The scoring rule shown on this week's real lists before anyone has played: had the last 7 days been a week of
 * circe, the best pick in each list and what the five would have scored, with the top scorer as captain.
 * Built with the same `slotPoints` the game uses.
 */
export function sampleFive(round: Round): { best: SamplePick[]; bestTotal: number } | null {
  const assets = roundAssets(round.id).filter((a) => a.change_7d != null);
  const best: SamplePick[] = [];
  for (const slot of SLOTS) {
    const list = assets.filter((a) => a.slot === slot);
    if (!list.length) continue;
    const points = slotPoints(Object.fromEntries(list.map((a) => [a.key, a.change_7d])));
    const top = list.reduce((a, b) => (b.change_7d! > a.change_7d! ? b : a));
    best.push({ slot, list: SLOT_INFO[slot].title, size: list.length, name: top.name, symbol: top.symbol, image: top.image, moved: top.change_7d!, points: points[top.key], captain: false });
  }
  if (best.length < 2) return null;
  // The armband goes where it earns most: the top scorer, and among equal scores the biggest mover.
  const captain = best.reduce((a, b) => (b.points > a.points || (b.points === a.points && b.moved > a.moved) ? b : a));
  captain.captain = true;
  const total = best.reduce((s, p) => s + p.points * (p.captain ? 2 : 1), 0);
  return { best, bestTotal: Math.round(total * 10) / 10 };
}

/**
 * Who a player is chasing in the week in play, and their head-to-head matches this week, for the home page:
 * "3.2 points behind Chidi", or "1.1 points ahead of Ada" when first; then each head-to-head score.
 */
export async function rivals(round: Round, player: { id: string; nickname: string }) {
  const { list } = await table(round);
  const at = list.findIndex((s) => s.player_id === player.id);
  const me = list[at];
  const other = at > 0 ? list[at - 1] : list[1];
  let chase: string | null = null;
  if (me?.total != null && other?.total != null) {
    const gap = Math.abs(other.total - me.total).toFixed(1);
    chase = gap === "0.0" ? `Level with ${other.nickname}` : at > 0 ? `${gap} points behind ${other.nickname}` : `${gap} points ahead of ${other.nickname}`;
  }
  const matches = leaguesOf(player.id).flatMap((l) =>
    leagueFixtures(l, round).flatMap((g) => {
      const home = g.home === player.nickname;
      if (!home && g.away !== player.nickname) return [];
      const opponent = home ? g.away : g.home;
      // A bye is played against the league average; it has no one to show here.
      return opponent ? [{ id: l.id, league: l.name, opponent, mine: home ? g.home_points : g.away_points, theirs: home ? g.away_points : g.home_points }] : [];
    }),
  );
  return { chase, matches };
}

/**
 * The season so far for one player, for the profile: the weeks of the current four-week season that have started,
 * how many the player played, their points, their best week and their best captain call. Live weeks count with
 * their live totals. Null before the first deadline.
 */
export async function seasonSoFar(playerId: string) {
  const latest = db().prepare("SELECT MAX(id) AS id FROM rounds WHERE status != 'open'").get() as { id: number | null };
  if (!latest.id) return null;
  const season = seasonOf(latest.id);
  const weeks: { week: number; total: number; captain: { symbol: string; points: number } | null }[] = [];
  for (let id = firstRoundOf(season); id <= latest.id; id++) {
    const round = getRound(id);
    if (!round) continue;
    const { list } = await table(round);
    const mine = list.find((s) => s.player_id === playerId);
    if (!mine || mine.total == null) continue;
    const points = standing(round);
    // What the armband actually earned: doubled, trebled with the chip, or the vice-captain's if the captain had no price.
    const scored = points ? squadScore(mine, points) : null;
    const slot = scored?.captain ?? mine.captain;
    const key = mine.picks[slot];
    const part = scored?.parts[slot];
    const capPoints = part && !part.void ? part.points * part.times : undefined;
    const asset = roundAssets(id).find((a) => a.slot === slot && a.key === key);
    weeks.push({ week: id, total: mine.total, captain: asset && capPoints != null ? { symbol: asset.symbol, points: capPoints } : null });
  }
  const best = weeks.reduce<(typeof weeks)[number] | null>((a, w) => (!a || w.total > a.total ? w : a), null);
  const captain = weeks.reduce<(typeof weeks)[number] | null>((a, w) => (w.captain && (!a?.captain || w.captain.points > a.captain.points) ? w : a), null);
  return {
    season,
    started: latest.id - firstRoundOf(season) + 1,
    of: ROUNDS_PER_SEASON,
    played: weeks.length,
    total: Math.round(weeks.reduce((s, w) => s + w.total, 0) * 10) / 10,
    best: best && { week: best.week, total: best.total },
    captain: captain?.captain ? { week: captain.week, ...captain.captain } : null,
  };
}

/**
 * A player's public record: every week they entered that has locked, with place, points, their five and the Solana
 * transactions that sealed the entries and the results, plus their trophies. The week still taking picks is left out,
 * since its fives are hidden until the deadline, and so is any wallet address: others only learn that one is linked.
 */
export async function recordOf(nickname: string) {
  const player = db().prepare("SELECT id, nickname, wallet FROM players WHERE nickname = ? COLLATE NOCASE").get(nickname) as
    | { id: string; nickname: string; wallet: string | null }
    | undefined;
  if (!player) return null;
  const ids = db().prepare("SELECT round_id FROM squads WHERE player_id = ? ORDER BY round_id DESC").all(player.id) as { round_id: number }[];
  const weeks = [];
  for (const { round_id } of ids) {
    const round = getRound(round_id);
    if (!round || round.status === "open") continue;
    const { list } = await table(round);
    const at = list.findIndex((s) => s.player_id === player.id);
    if (at < 0) continue;
    const s = list[at];
    const assets = roundAssets(round.id);
    weeks.push({
      round: round.id, status: round.status, place: at + 1, of: list.length, total: s.total, squad_id: s.id,
      captain: s.captain, chip: s.chip ?? null,
      picks: SLOTS.flatMap((slot) => {
        const a = assets.find((x) => x.slot === slot && x.key === s.picks[slot]);
        return a ? [{ slot, key: a.key, symbol: a.symbol, name: a.name, image: a.image }] : [];
      }),
      seal_tx: round.seal_tx, results_tx: round.results_tx,
    });
  }
  const done = weeks.filter((w) => w.total != null);
  return {
    nickname: player.nickname, wallet_linked: Boolean(player.wallet), rpc: rpcUrl(),
    summary: {
      weeks: weeks.length,
      wins: weeks.filter((w) => w.place === 1).length,
      top3: weeks.filter((w) => w.place <= 3).length,
      best: weeks.length ? Math.min(...weeks.map((w) => w.place)) : null,
      points: done.length ? Math.round(done.reduce((n, w) => n + w.total!, 0) * 10) / 10 : 0,
    },
    weeks,
    trophies: trophiesOf(player.id),
  };
}
