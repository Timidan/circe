import { createHash, randomBytes } from "node:crypto";
import { FIRST_DEADLINE, LOCK_PRICE_MAX_AGE, ROUND_SECONDS, firstRoundOf, seasonOf, seasonWeeks } from "./config.ts";
import { UserError, db, now, tx } from "./db.ts";
import { merkleRoot } from "./merkle.ts";
import { CHIPS, SLOTS, change, isSlot, slotPoints, squadScore, type Chip, type Entry, type Rules, type Slot } from "./scoring.ts";
import type { Asset } from "./slots.ts";

// Rounds, their lists and prices, and the squads entered in them. Nothing here talks to the network:
// prices are handed in by the engine, so every step can be tested and rehearsed.

export type Round = {
  id: number; starts_at: number; ends_at: number; status: "open" | "live" | "final";
  lists_built_at: number | null; locked_at: number | null; settled_at: number | null;
  seal_root: string | null; seal_count: number | null; seal_tx: string | null;
  results_root: string | null; results_count: number | null; results_tx: string | null;
};
export type RoundAsset = {
  slot: Slot; key: string; kind: string; ref: string; name: string; symbol: string; image: string | null; note: string | null; source: string;
  price_listed: number | null; change_7d: number | null; price_now: number | null; price_now_at: number | null;
  price_lock: number | null; price_final: number | null; change: number | null; points: number | null; picked: number;
  /** JSON array of prices over the seven days before the list was built. */
  spark: string | null;
};
export type Squad = Entry & {
  id: string; round_id: number; player_id: string; nickname: string; wallet: string | null; salt: string; hash: string;
  /** The player's guess at the largest coin's change over the week, in percent. It only ever separates level scores. */
  guess: number | null;
  carried: number; points: number | null; created_at: number; updated_at: number;
};
export type Points = Record<Slot, Record<string, number>>;

/** The round still taking squads at time t: the one whose deadline comes next. */
export const openRoundId = (t = now()) => (t < FIRST_DEADLINE ? 1 : Math.floor((t - FIRST_DEADLINE) / ROUND_SECONDS) + 2);

export function ensureRound(id: number): Round {
  const starts = FIRST_DEADLINE + (id - 1) * ROUND_SECONDS;
  db().prepare("INSERT OR IGNORE INTO rounds (id, starts_at, ends_at) VALUES (?, ?, ?)").run(id, starts, starts + ROUND_SECONDS);
  return getRound(id)!;
}

export const getRound = (id: number) => db().prepare("SELECT * FROM rounds WHERE id = ?").get(id) as unknown as Round | undefined;

/** Rounds that are not finished yet, oldest first. */
export const unfinished = () => db().prepare("SELECT * FROM rounds WHERE status != 'final' ORDER BY id").all() as unknown as Round[];

export const roundAssets = (id: number) =>
  db().prepare("SELECT * FROM round_assets WHERE round_id = ? ORDER BY slot, rowid").all(id) as unknown as RoundAsset[];

/** Whether anyone has entered the round yet. From the first squad on, its lists are frozen. */
export const hasSquads = (id: number) => db().prepare("SELECT 1 FROM squads WHERE round_id = ? LIMIT 1").get(id) != null;

/**
 * Publish a round's lists. Until the first squad is saved they are replaced whole, or with `fill`, only lists that are
 * still empty are filled and the rest stay as players see them. From the first squad on they are frozen:
 * nothing is added or removed, so every squad is complete and is ranked within the lists its player chose from.
 * Only the notes and listed prices of assets already there are refreshed.
 */
export function saveLists(id: number, assets: Asset[], opts: { fill?: boolean } = {}) {
  tx(() => {
    const d = db();
    if (hasSquads(id)) {
      const refresh = d.prepare("UPDATE round_assets SET note = ?, price_listed = ?, change_7d = ?, spark = ? WHERE round_id = ? AND slot = ? AND key = ?");
      for (const a of assets) refresh.run(a.note, a.price, a.change7d, sparkJson(a), id, a.slot, a.key);
    } else {
      const existing = opts.fill ? roundAssets(id) : [];
      if (!opts.fill) d.prepare("DELETE FROM round_assets WHERE round_id = ?").run(id);
      const filled = new Set(existing.map((a) => a.slot));
      const insert = d.prepare(
        `INSERT INTO round_assets (round_id, slot, key, kind, ref, name, symbol, image, note, source, price_listed, change_7d, spark)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      // Prices are stored by key alone, so a key may appear once in a round. The first list to claim it keeps it.
      const seen = new Set(existing.map((a) => a.key));
      for (const a of assets) {
        if (seen.has(a.key) || filled.has(a.slot)) continue;
        seen.add(a.key);
        insert.run(id, a.slot, a.key, a.kind, a.ref, a.name, a.symbol, a.image, a.note, a.source, a.price, a.change7d, sparkJson(a));
      }
    }
    d.prepare("UPDATE rounds SET lists_built_at = ? WHERE id = ?").run(now(), id);
  });
}

const sparkJson = (a: Asset) => (a.spark?.length ? JSON.stringify(a.spark) : null);

/** One price point per asset per quarter hour is kept for the week's charts. The first price seen in a quarter stands. */
export const POINT_SECONDS = 900;

/** Record the latest known price of each asset. Pages and tables read this, never the price API. */
export function savePrices(roundId: number, prices: Record<string, number>) {
  const d = db();
  const set = d.prepare("UPDATE round_assets SET price_now = ?, price_now_at = ? WHERE round_id = ? AND key = ?");
  const point = d.prepare("INSERT OR IGNORE INTO price_points (round_id, key, t, price) VALUES (?, ?, ?, ?)");
  const t = now();
  tx(() => {
    for (const [key, price] of Object.entries(prices)) {
      if (!Number.isFinite(price) || price < 0) continue;
      set.run(price, t, roundId, key);
      point.run(roundId, key, t - (t % POINT_SECONDS), price);
    }
  });
}

/** Each asset's price through a round, oldest first, from `from` (usually the deadline) on. */
export function pricePaths(roundId: number, from: number): Map<string, number[]> {
  const rows = db().prepare("SELECT key, price FROM price_points WHERE round_id = ? AND t >= ? ORDER BY key, t").all(roundId, from - POINT_SECONDS) as { key: string; price: number }[];
  const out = new Map<string, number[]>();
  for (const r of rows) (out.get(r.key) ?? out.set(r.key, []).get(r.key)!).push(r.price);
  return out;
}

/**
 * Each asset's move over the last 24 hours, from its quarter-hour prices: the first point a day ago against the latest
 * price. An asset with no point within an hour of a day ago has no move yet.
 */
export function dayMoves(roundId: number, t = now()): Record<string, number> {
  const from = t - 86_400;
  // SQLite takes `price` from the row that holds MIN(t).
  const rows = db()
    .prepare("SELECT p.key, p.price, MIN(p.t) AS at, a.price_now FROM price_points p JOIN round_assets a ON a.round_id = p.round_id AND a.key = p.key WHERE p.round_id = ? AND p.t >= ? GROUP BY p.key")
    .all(roundId, from - POINT_SECONDS) as { key: string; price: number; at: number; price_now: number | null }[];
  const out: Record<string, number> = {};
  for (const r of rows) {
    const moved = r.at <= from + 3600 ? change(r.price, r.price_now) : null;
    if (moved != null) out[r.key] = moved;
  }
  return out;
}

/** Some assets' prices at each quarter hour from `from` on, with the time: for charts drawn against the clock. */
export function priceSeries(roundId: number, from: number, keys: string[]): { t: number; price: Record<string, number> }[] {
  if (!keys.length) return [];
  const rows = db()
    .prepare(`SELECT t, key, price FROM price_points WHERE round_id = ? AND t >= ? AND key IN (${keys.map(() => "?").join(", ")}) ORDER BY t`)
    .all(roundId, from - POINT_SECONDS, ...keys) as { t: number; key: string; price: number }[];
  const at = new Map<number, Record<string, number>>();
  for (const r of rows) (at.get(r.t) ?? at.set(r.t, {}).get(r.t)!)[r.key] = r.price;
  return [...at].map(([t, price]) => ({ t, price }));
}

/**
 * The average move of some picks since their starting price, through a round: `x` runs from the deadline (0) to the
 * end of the round (1), `y` is the move in percent. A quarter hour missing most prices is left out, so a gap in the
 * data never shows as a spike. Drawn on the results screen and on the share image.
 */
export function weekMoves(round: Pick<Round, "id" | "starts_at" | "ends_at">, lock: Map<string, number>): { x: number; y: number }[] {
  const keys = [...lock.keys()];
  const span = round.ends_at - round.starts_at;
  return priceSeries(round.id, round.starts_at, keys).flatMap(({ t, price }) => {
    const moves = keys.filter((k) => price[k] != null).map((k) => (price[k] / lock.get(k)! - 1) * 100);
    if (moves.length * 2 < keys.length) return [];
    return [{ x: Math.min(1, Math.max(0, (t - round.starts_at) / span)), y: moves.reduce((s, m) => s + m, 0) / moves.length }];
  });
}

/**
 * Every squad's points through a round, as the table stood at each step: the race. `x` runs from the deadline (0) to
 * the end of the round (1); `lines` holds one row of totals per squad id, in step with `x`. The first step is the
 * deadline itself, where nothing has moved: every pick sits on the halfway mark, so squads start level but for what
 * their captain multiplies. An asset with no price at a step keeps its last one, so a gap in the data never shows as
 * a jump.
 * ponytail: worked out from the stored prices on each request, about 40,000 rows for a full week. Cache per round and
 * minute if a page ever feels slow.
 */
export function race(round: Round, list: Entry[], ids: string[], rules?: Rules, steps = 84): { x: number[]; lines: Map<string, number[]> } {
  const assets = roundAssets(round.id);
  // Prices from the deadline on: the step stored just before it belongs to the week before the lock.
  const series = priceSeries(round.id, round.starts_at, assets.map((a) => a.key)).filter((p) => p.t >= round.starts_at);
  const stride = Math.max(1, Math.ceil(series.length / steps));
  const span = round.ends_at - round.starts_at;
  const last: Record<string, number | null> = Object.fromEntries(assets.map((a) => [a.key, a.price_lock]));
  const x: number[] = [];
  const lines = new Map(ids.map((id) => [id, [] as number[]]));
  const mark = (at: number) => {
    const { points } = pointsFrom(assets, (a) => last[a.key]);
    x.push(at);
    list.forEach((s, i) => lines.get(ids[i])!.push(squadScore(s, points, rules).total));
  };
  mark(0);
  series.forEach(({ t, price }, i) => {
    Object.assign(last, price);
    if (i % stride === 0 || i === series.length - 1) mark(Math.min(1, Math.max(0, (t - round.starts_at) / span)));
  });
  return { x, lines };
}

// ---------------------------------------------------------------------------------------------------------------
// Squads

type SquadRow = Omit<Squad, "picks" | "ranking"> & { picks: string; ranking: string | null };
const toSquad = (r: SquadRow): Squad => ({ ...r, picks: JSON.parse(r.picks), ranking: r.ranking ? JSON.parse(r.ranking) : null });

export function squads(roundId: number): Squad[] {
  const rows = db()
    .prepare("SELECT s.*, p.nickname, p.wallet FROM squads s JOIN players p ON p.id = s.player_id WHERE s.round_id = ? ORDER BY s.points DESC, s.created_at, s.id")
    .all(roundId) as unknown as SquadRow[];
  return rows.map(toSquad);
}

export const squadOf = (roundId: number, playerId: string) => squads(roundId).find((s) => s.player_id === playerId);

export function squadById(id: string): Squad | undefined {
  const row = db().prepare("SELECT s.*, p.nickname, p.wallet FROM squads s JOIN players p ON p.id = s.player_id WHERE s.id = ?").get(id) as unknown as SquadRow | undefined;
  return row && toSquad(row);
}

/**
 * The exact text that is hashed for a squad. It covers every choice, and the salt stops it being guessed before the deadline.
 * After the deadline it is published as it stands, so anyone can hash it and compare.
 */
export function sealedText(roundId: number, playerId: string, e: Entry & { guess?: number | null }, salt: string): string {
  const picks = Object.fromEntries(SLOTS.map((s) => [s, e.picks[s] ?? null]));
  return JSON.stringify({ round: roundId, player: playerId, picks, captain: e.captain, vice: e.vice ?? null, ranking: e.ranking ?? null, chip: e.chip ?? null, guess: e.guess ?? null, salt });
}

/** A squad's fingerprint: the SHA-256 of its sealed text. */
export const fingerprint = (roundId: number, playerId: string, e: Entry & { guess?: number | null }, salt: string) =>
  createHash("sha256").update(sealedText(roundId, playerId, e, salt)).digest("hex");

/** How many of each chip the player still holds in the season that `roundId` belongs to. */
export function chipsLeft(playerId: string, roundId: number): Record<Chip, number> {
  const first = firstRoundOf(seasonOf(roundId));
  const used = db()
    .prepare("SELECT chip, MAX(round_id) AS last FROM squads WHERE player_id = ? AND round_id >= ? AND round_id < ? AND round_id != ? AND chip IS NOT NULL GROUP BY chip")
    .all(playerId, first, firstRoundOf(seasonOf(roundId) + 1), roundId) as unknown as { chip: Chip; last: number }[];
  // The week's top score in a league gives back a Captain ×3 played before it was known (src/lib/trophies.ts), one spare
  // at most. Week N settles as week N+1 locks, so its win counts against a Captain ×3 played up to week N+1, and can be
  // played from week N+2.
  const wonSince = (last: number) =>
    db().prepare("SELECT 1 FROM trophies WHERE player_id = ? AND kind = 'week' AND league_id != '' AND round_id >= ? AND round_id < ?").get(playerId, last - 1, roundId) != null;
  return Object.fromEntries(
    CHIPS.map((c) => {
      const last = used.find((u) => u.chip === c)?.last;
      return [c, last == null || (c === "triple" && wonSince(last)) ? 1 : 0];
    }),
  ) as Record<Chip, number>;
}

/** `round` is the week the picks were made for, when the client says so. */
export type SquadExtras = { vice?: unknown; ranking?: unknown; chip?: unknown; guess?: unknown; round?: unknown };

/** Save or replace a player's squad for the open round. Everything from the client is checked here. */
export function saveSquad(playerId: string, picks: Record<string, unknown>, captain: unknown, extras: SquadExtras = {}): Squad {
  const round = ensureRound(openRoundId());
  if (now() >= round.starts_at || round.status !== "open") throw new UserError("The deadline has passed for this round.");
  // A page opened before a deadline can be sent after it. Those picks were for the week that closed, so they are
  // refused, not quietly entered into the next week.
  const asked = Number(extras.round);
  if (extras.round != null && extras.round !== "" && Number.isInteger(asked) && asked !== round.id)
    throw new UserError(`The deadline for week ${asked} has passed. Your picks were not saved.`);
  if (!isSlot(captain)) throw new UserError("Choose a captain.");

  const assets = roundAssets(round.id);
  if (!assets.length) throw new UserError("This week's lists are not ready yet. Try again in a few minutes.", 503);
  const listed = new Set(assets.map((a) => `${a.slot}:${a.key}`));
  // A list that came back empty this week is skipped for everyone, so one missing data feed cannot stop the round.
  const inPlay = SLOTS.filter((slot) => assets.some((a) => a.slot === slot));
  if (!inPlay.includes(captain)) throw new UserError("Choose a captain from a list that is in play this week.");
  const clean: Partial<Record<Slot, string>> = {};
  for (const slot of inPlay) {
    const key = picks?.[slot];
    if (typeof key !== "string" || !listed.has(`${slot}:${key}`)) throw new UserError("Pick one from every list.");
    clean[slot] = key;
  }

  let vice: Slot | null = null;
  if (extras.vice != null && extras.vice !== "") {
    if (!isSlot(extras.vice) || extras.vice === captain || !inPlay.includes(extras.vice)) throw new UserError("The backup captain must be a different pick from the captain.");
    vice = extras.vice;
  }
  let ranking: Slot[] | null = null;
  if (extras.ranking != null) {
    const r = extras.ranking;
    if (!Array.isArray(r) || r.length !== SLOTS.length || !SLOTS.every((s) => r.includes(s))) throw new UserError("Rank all five picks, each once.");
    // A list that is not in play goes last, so it cannot take a weight away from a real pick.
    ranking = [...(r as Slot[]).filter((s) => inPlay.includes(s)), ...(r as Slot[]).filter((s) => !inPlay.includes(s))];
  }
  let chip: Chip | null = null;
  if (extras.chip != null && extras.chip !== "") {
    if (!CHIPS.includes(extras.chip as Chip)) throw new UserError("That boost does not exist.");
    chip = extras.chip as Chip;
  }

  let guess: number | null = null;
  if (extras.guess != null && extras.guess !== "") {
    guess = Number(extras.guess);
    if (!Number.isFinite(guess) || guess < -100 || guess > 1000) throw new UserError("Give the tie-break guess as a percentage between -100 and 1000.");
    guess = Math.round(guess * 10) / 10;
  }

  const entry = { picks: clean, captain, vice, ranking, chip, guess };
  const salt = randomBytes(16).toString("hex");
  const hash = fingerprint(round.id, playerId, entry, salt);
  return tx(() => {
    // Checked inside the transaction so two saves cannot both spend the same chip.
    if (chip && chipsLeft(playerId, round.id)[chip] < 1) throw new UserError(`You have already used that boost in ${seasonWeeks(round.id)}.`);
    const t = now();
    db().prepare(
      `INSERT INTO squads (id, round_id, player_id, picks, captain, vice, ranking, chip, guess, salt, hash, carried, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT (round_id, player_id) DO UPDATE SET picks = excluded.picks, captain = excluded.captain, vice = excluded.vice,
         ranking = excluded.ranking, chip = excluded.chip, guess = excluded.guess, salt = excluded.salt, hash = excluded.hash, carried = 0, updated_at = excluded.updated_at`,
    ).run(randomBytes(8).toString("hex"), round.id, playerId, JSON.stringify(clean), captain, vice, ranking && JSON.stringify(ranking), chip, guess, salt, hash, t, t);
    return squadOf(round.id, playerId)!;
  });
}

/**
 * Rounds in a row, ending with the latest locked one, in which the player picked a squad themselves.
 * One carried-over round is forgiven, so a single missed Sunday does not end a streak; it does not add to it either.
 */
export function streak(playerId: string): number {
  const last = db().prepare("SELECT MAX(id) AS id FROM rounds WHERE status != 'open'").get() as { id: number | null };
  if (!last.id) return 0;
  const mine = new Map(
    (db().prepare("SELECT round_id, carried FROM squads WHERE player_id = ?").all(playerId) as { round_id: number; carried: number }[]).map((r) => [r.round_id, r.carried]),
  );
  let n = 0;
  let freeze = 1;
  for (let id = last.id; id >= 1 && mine.has(id); id--) {
    if (mine.get(id) === 0) n++;
    else if (freeze-- <= 0) break;
  }
  return n;
}

// ---------------------------------------------------------------------------------------------------------------
// Locking and settling. Both are single transactions guarded by the round's status, so a repeat call does nothing.

/** A squad left untouched is carried into the next round at most this many times, so abandoned squads fade out. */
const MAX_CARRIES = 2;

function carryOver(round: Round) {
  const assets = roundAssets(round.id);
  const listed = new Set(assets.map((a) => `${a.slot}:${a.key}`));
  const inPlay = SLOTS.filter((slot) => assets.some((a) => a.slot === slot));
  const have = new Set(squads(round.id).map((s) => s.player_id));
  const insert = db().prepare(
    `INSERT INTO squads (id, round_id, player_id, picks, captain, vice, ranking, chip, salt, hash, carried, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`);
  let carried = 0;
  for (const prev of squads(round.id - 1)) {
    if (have.has(prev.player_id) || prev.carried >= MAX_CARRIES) continue;
    // Carried only when it is still a complete, valid squad for this round's lists.
    if (!inPlay.includes(prev.captain) || !inPlay.every((slot) => listed.has(`${slot}:${prev.picks[slot]}`))) continue;
    if (SLOTS.some((slot) => prev.picks[slot] && !inPlay.includes(slot))) continue;
    const entry: Entry = { picks: prev.picks, captain: prev.captain, vice: prev.vice, ranking: prev.ranking, chip: null };
    const salt = randomBytes(16).toString("hex");
    const t = now();
    insert.run(randomBytes(8).toString("hex"), round.id, prev.player_id, JSON.stringify(prev.picks), prev.captain, prev.vice ?? null,
      prev.ranking ? JSON.stringify(prev.ranking) : null, salt, fingerprint(round.id, prev.player_id, entry, salt), prev.carried + 1, t, t);
    carried++;
  }
  return carried;
}

/**
 * Close a round to new squads and fix every asset's starting price.
 * Returns null when the round was not open, which makes a second call harmless.
 * `after` runs inside the same transaction, so fixtures and the lock stand or fall together.
 */
export function lockRound(id: number, after?: () => void): { squads: number; carried: number } | null {
  return tx(() => {
    const d = db();
    const t = now();
    if (d.prepare("UPDATE rounds SET status = 'live', locked_at = ? WHERE id = ? AND status = 'open'").run(t, id).changes !== 1) return null;
    const round = getRound(id)!;
    const carried = carryOver(round);
    // The engine refreshes price_now just before calling this. An asset with no recent price gets no starting price,
    // which voids it for the round: an old price would hand a head start to anyone who saw the asset move since.
    d.prepare("UPDATE round_assets SET price_lock = CASE WHEN price_now_at >= ? THEN price_now END WHERE round_id = ?").run(t - LOCK_PRICE_MAX_AGE, id);
    const entered = squads(id);
    const count = d.prepare("UPDATE round_assets SET picked = ? WHERE round_id = ? AND slot = ? AND key = ?");
    for (const a of roundAssets(id)) count.run(entered.filter((s) => s.picks[a.slot] === a.key).length, id, a.slot, a.key);
    // One fingerprint for the whole round. Publishing it proves afterwards that no squad was changed or added.
    d.prepare("UPDATE rounds SET seal_root = ?, seal_count = ? WHERE id = ?").run(merkleRoot(entered.map((s) => s.hash)), entered.length, id);
    after?.();
    return { squads: entered.length, carried };
  });
}

/** Points for every asset from a set of end prices: the latest known prices while a round is live, final ones after. */
export function pointsFrom(assets: RoundAsset[], end: (a: RoundAsset) => number | null): { points: Points; changes: Record<string, number | null> } {
  const points = {} as Points;
  const changes: Record<string, number | null> = {};
  for (const slot of SLOTS) {
    const inSlot = Object.fromEntries(assets.filter((a) => a.slot === slot).map((a) => [a.key, change(a.price_lock, end(a))]));
    Object.assign(changes, inSlot);
    points[slot] = slotPoints(inSlot);
  }
  return { points, changes };
}

/** Points per asset for a round as it stands: live from the latest prices, final from what was stored. Null while open. */
export function standing(round: Round): Points | null {
  if (round.status === "open") return null;
  const assets = roundAssets(round.id);
  if (round.status === "live") return pointsFrom(assets, (a) => a.price_now ?? a.price_lock).points;
  const points = {} as Points;
  for (const slot of SLOTS) points[slot] = Object.fromEntries(assets.filter((a) => a.slot === slot && a.points != null).map((a) => [a.key, a.points!]));
  return points;
}

/** Share of squads that chose each asset, 0 to 1, among the given squads. */
export function shares(entered: Entry[]): Points {
  const out = Object.fromEntries(SLOTS.map((s) => [s, {}])) as Points;
  if (!entered.length) return out;
  for (const e of entered) for (const slot of SLOTS) if (e.picks[slot]) out[slot][e.picks[slot]!] = (out[slot][e.picks[slot]!] ?? 0) + 1 / entered.length;
  return out;
}

/**
 * One squad's line in the final standings, as a leaf of the results root: the SHA-256 of "<squad fingerprint>:<total>",
 * the total to one decimal ("39.0"). Both are public once a round is final, so anyone can rebuild the root.
 */
export const resultLeaf = (hash: string, total: number) => createHash("sha256").update(`${hash}:${total.toFixed(1)}`).digest("hex");

/**
 * Finish a round: fix end prices, score every asset and every squad under the default rules, and fingerprint the
 * final standings. Returns the points per asset, or null when the round was not live.
 */
export function settleRound(id: number, after?: (points: Points) => void): Points | null {
  return tx(() => {
    const d = db();
    if (d.prepare("UPDATE rounds SET status = 'final', settled_at = ? WHERE id = ? AND status = 'live'").run(now(), id).changes !== 1) return null;
    // The engine refreshed prices in this same step. An asset the API has stopped reporting ends on its last known price:
    // voiding it instead would turn a token that collapsed and was delisted into a middling pick.
    d.prepare("UPDATE round_assets SET price_final = COALESCE(price_now, price_lock) WHERE round_id = ?").run(id);
    const assets = roundAssets(id);
    const { points, changes } = pointsFrom(assets, (a) => a.price_final);
    const setAsset = d.prepare("UPDATE round_assets SET change = ?, points = ? WHERE round_id = ? AND slot = ? AND key = ?");
    for (const a of assets) setAsset.run(changes[a.key] ?? null, points[a.slot][a.key] ?? null, id, a.slot, a.key);
    const setSquad = d.prepare("UPDATE squads SET points = ? WHERE id = ?");
    const results: string[] = [];
    for (const s of squads(id)) {
      const total = squadScore(s, points).total;
      setSquad.run(total, s.id);
      results.push(resultLeaf(s.hash, total));
    }
    // The final standings are fingerprinted the moment they are known, with or without a key to publish them.
    d.prepare("UPDATE rounds SET results_root = ?, results_count = ? WHERE id = ?").run(merkleRoot(results), results.length, id);
    after?.(points);
    return points;
  });
}

/** The largest coin's change over the round so far, in percent. Tie-break guesses are measured against it. */
export function tieBreakActual(round: Round): number | null {
  const first = roundAssets(round.id).find((a) => a.slot === "blue");
  const c = first && change(first.price_lock, round.status === "final" ? first.price_final : (first.price_now ?? first.price_lock));
  return c == null ? null : c * 100;
}

/**
 * Table order: most points first. Level scores are separated by the closer tie-break guess,
 * then by the better captain's pick, then by who saved their squad first.
 */
export function byPlace<T extends Squad & { total: number | null }>(rows: T[], points: Points, actual: number | null): T[] {
  const miss = (s: T) => (actual == null || s.guess == null ? Infinity : Math.abs(s.guess - actual));
  const captain = (s: T) => points[s.captain]?.[s.picks[s.captain] ?? ""] ?? 0;
  return [...rows].sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || miss(a) - miss(b) || captain(b) - captain(a) || a.updated_at - b.updated_at);
}

/**
 * A squad nobody picked, to measure yourself against: the first asset on each list, captained by the largest coin.
 * It gives a solo player or a league of two something to beat.
 */
export function benchmark(round: Round): Entry | null {
  const assets = roundAssets(round.id);
  // A list that is empty this week is left out, as it is for players.
  const picks = Object.fromEntries(SLOTS.flatMap((slot) => assets.filter((a) => a.slot === slot).slice(0, 1).map((a) => [slot, a.key]))) as Partial<Record<Slot, string>>;
  return picks.blue ? { picks, captain: "blue" } : null;
}

/** A round's squads in table order under the default rules: no totals while open, live totals from the latest prices, stored totals once final. */
export async function table(round: Round) {
  const list = squads(round.id);
  const points = standing(round);
  if (!points) return { list: list.map((s) => ({ ...s, total: null as number | null })), points: null };
  const scored = list.map((s) => ({ ...s, total: (round.status === "final" ? s.points : squadScore(s, points).total) as number | null }));
  return { list: byPlace(scored, points, tieBreakActual(round)), points };
}
