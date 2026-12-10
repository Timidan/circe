import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

// ponytail: one SQLite file on one server. Move to Postgres if this ever needs two app instances.
const target = process.env.DATABASE_FILE ?? "data/longball.db";
const file = target === ":memory:" ? target : resolve(/*turbopackIgnore: true*/ target);

// Schema changes go in a new entry at the end. Each runs once, in order, tracked by PRAGMA user_version.
const MIGRATIONS = [
  `
CREATE TABLE players (
  id TEXT PRIMARY KEY, nickname TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL);
-- Names are the only identity in a table, so no two players may share one, whatever the capitals.
CREATE UNIQUE INDEX players_nickname ON players (nickname COLLATE NOCASE);
-- A short-lived code that moves a player to another device. Only its hash is kept.
CREATE TABLE transfers (code_hash TEXT PRIMARY KEY, player_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE rounds (
  id INTEGER PRIMARY KEY, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'live', 'final')),
  lists_built_at INTEGER, locked_at INTEGER, settled_at INTEGER,
  seal_root TEXT, seal_count INTEGER, seal_tx TEXT);
CREATE TABLE round_assets (
  round_id INTEGER NOT NULL, slot TEXT NOT NULL, key TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL,
  name TEXT NOT NULL, symbol TEXT NOT NULL, image TEXT, note TEXT, source TEXT NOT NULL,
  price_listed REAL, change_7d REAL, price_now REAL, price_now_at INTEGER,
  price_lock REAL, price_final REAL, change REAL, points REAL, picked INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (round_id, slot, key));
CREATE TABLE squads (
  id TEXT PRIMARY KEY, round_id INTEGER NOT NULL, player_id TEXT NOT NULL,
  picks TEXT NOT NULL, captain TEXT NOT NULL, vice TEXT, ranking TEXT, chip TEXT, guess REAL,
  salt TEXT NOT NULL, hash TEXT NOT NULL, carried INTEGER NOT NULL DEFAULT 0, points REAL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE (round_id, player_id));
CREATE INDEX squads_player ON squads (player_id, round_id);
CREATE TABLE leagues (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, owner_id TEXT NOT NULL,
  rules TEXT NOT NULL, start_round INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE league_members (
  league_id TEXT NOT NULL, player_id TEXT NOT NULL, joined_round INTEGER NOT NULL, joined_at INTEGER NOT NULL,
  PRIMARY KEY (league_id, player_id));
CREATE INDEX members_player ON league_members (player_id);
-- One row per member per settled round: the squad's total under that league's own rules, and how the round went.
CREATE TABLE league_scores (
  league_id TEXT NOT NULL, round_id INTEGER NOT NULL, player_id TEXT NOT NULL,
  points REAL NOT NULL, opponent_id TEXT, opponent_points REAL, match_points INTEGER, median_points INTEGER,
  captain_key TEXT, survived INTEGER,
  PRIMARY KEY (league_id, round_id, player_id));
CREATE TABLE fixtures (
  league_id TEXT NOT NULL, round_id INTEGER NOT NULL, home_id TEXT NOT NULL, away_id TEXT,
  PRIMARY KEY (league_id, round_id, home_id));
CREATE TABLE cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL);
`,
  `
-- The seven days before a list was built, from Coingecko's sparkline: a JSON array of prices, oldest first.
ALTER TABLE round_assets ADD COLUMN spark TEXT;
-- The price of every asset through a round, one point per 15 minutes, for the week's charts.
CREATE TABLE price_points (round_id INTEGER NOT NULL, key TEXT NOT NULL, t INTEGER NOT NULL, price REAL NOT NULL, PRIMARY KEY (round_id, key, t));
`,
  `
-- A Solana wallet the player proved they hold by signing a message. One wallet, one player.
ALTER TABLE players ADD COLUMN wallet TEXT;
CREATE UNIQUE INDEX players_wallet ON players (wallet) WHERE wallet IS NOT NULL;
-- The message a wallet was asked to sign, kept until it is signed or expires. One open request per address.
CREATE TABLE wallet_challenges (address TEXT PRIMARY KEY, message TEXT NOT NULL, expires_at INTEGER NOT NULL);
`,
  `
-- A browser that asked for deadline reminders: the address its push service gave it, and whose browser it is.
CREATE TABLE push_subscriptions (endpoint TEXT PRIMARY KEY, player_id TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX push_player ON push_subscriptions (player_id);
-- Reminders already sent, so a tick never sends the same one twice.
CREATE TABLE reminders (round_id INTEGER NOT NULL, player_id TEXT NOT NULL, kind TEXT NOT NULL, sent_at INTEGER NOT NULL,
  PRIMARY KEY (round_id, player_id, kind));
`,
  `
-- The final standings, fingerprinted like the entries: a root over every squad's result, and its memo on Solana.
ALTER TABLE rounds ADD COLUMN results_root TEXT;
ALTER TABLE rounds ADD COLUMN results_count INTEGER;
ALTER TABLE rounds ADD COLUMN results_tx TEXT;
`,
  `
-- A trophy: a player who topped a week (kind 'week') or a season ('season'), across circe (league_id '') or in one
-- league. mint and tx are set once it is minted to the player's wallet on Solana.
CREATE TABLE trophies (player_id TEXT NOT NULL, round_id INTEGER NOT NULL, league_id TEXT NOT NULL, kind TEXT NOT NULL,
  points REAL NOT NULL, created_at INTEGER NOT NULL, mint TEXT, tx TEXT, PRIMARY KEY (player_id, round_id, league_id, kind));
`,
  `
-- Whether the player's linked wallet held a Seeker Genesis Token when last checked on mainnet (1 or 0), and when.
-- Unknown (NULL) until checked; cleared when the wallet changes. Gates Seeker-only leagues.
ALTER TABLE players ADD COLUMN seeker INTEGER;
ALTER TABLE players ADD COLUMN seeker_at INTEGER;
`,
  `
-- When a trophy was minted to its winner's wallet, so minting can be capped per day.
ALTER TABLE trophies ADD COLUMN minted_at INTEGER;
`,
];

const g = globalThis as unknown as { __longballDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__longballDb) {
    if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
    const d = new DatabaseSync(file);
    d.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
    const { user_version: at } = d.prepare("PRAGMA user_version").get() as { user_version: number };
    for (let v = at; v < MIGRATIONS.length; v++) {
      d.exec("BEGIN");
      try {
        d.exec(MIGRATIONS[v]);
        d.exec(`PRAGMA user_version = ${v + 1}`);
        d.exec("COMMIT");
      } catch (e) {
        d.exec("ROLLBACK");
        throw e;
      }
    }
    g.__longballDb = d;
  }
  return g.__longballDb;
}

/**
 * Copy the whole database to `backups/<name>.db` beside it, unless that copy already exists, and keep only the newest
 * 14 copies. Returns the new file's path, or null when nothing was written.
 * ponytail: the copies sit on the same disk, so they cover a bad write or a bug, not a lost server. Pull them off the
 * server if that matters.
 */
export function snapshot(name: string): string | null {
  if (file === ":memory:") return null;
  const dir = join(dirname(file), "backups");
  const path = join(dir, `${name}.db`);
  if (existsSync(path)) return null;
  mkdirSync(dir, { recursive: true });
  db().exec(`VACUUM INTO '${path.replace(/'/g, "''")}'`);
  const copies = readdirSync(dir).filter((f) => f.endsWith(".db")).map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }));
  for (const old of copies.sort((a, b) => b.t - a.t).slice(14)) unlinkSync(join(dir, old.f));
  return path;
}

let depth = 0;

/** Run `fn` in one transaction. A throw rolls everything back. A call made inside another joins the outer transaction. */
export function tx<T>(fn: () => T): T {
  if (depth > 0) return fn();
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  depth++;
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  } finally {
    depth--;
  }
}

const clock = globalThis as unknown as { __longballClock?: () => number };
export const now = () => clock.__longballClock?.() ?? Math.floor(Date.now() / 1000);
/** Tests and rehearsals move the clock; nothing else should. Pass null to return to real time. */
export const setClock = (fn: (() => number) | null) => void (clock.__longballClock = fn ?? undefined);

/** An error whose message is safe and useful to show to the player. Anything else is a bug and is reported as one. */
export class UserError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
