import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { UserError, db, now } from "./db.ts";

// There are no accounts: a player is a nickname plus a random token kept in a cookie on their device.
const COOKIE = "lb_player";
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

export type Player = { id: string; nickname: string; wallet?: string | null };

export async function currentPlayer(): Promise<Player | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (db().prepare("SELECT id, nickname, wallet FROM players WHERE token_hash = ?").get(hashOf(token)) as Player | undefined) ?? null;
}

/** Attach a wallet the player has just proved they hold. A wallet belongs to one player. */
export function linkWallet(playerId: string, address: string) {
  const owner = db().prepare("SELECT id FROM players WHERE wallet = ?").get(address) as { id: string } | undefined;
  if (owner && owner.id !== playerId) throw new UserError("This wallet is already linked to another player.", 409);
  // A different wallet has to be checked again for a Seeker Genesis Token.
  db().prepare("UPDATE players SET seeker = NULL, seeker_at = NULL WHERE id = ? AND wallet IS NOT ?").run(playerId, address);
  db().prepare("UPDATE players SET wallet = ? WHERE id = ?").run(address, playerId);
}

/**
 * Sign this device in as the player who owns a proven wallet. Like a transfer code, it moves the player here:
 * a player is signed in on one device at a time.
 */
export async function signInWithWallet(address: string): Promise<Player> {
  const player = db().prepare("SELECT id, nickname, wallet FROM players WHERE wallet = ?").get(address) as Player | undefined;
  if (!player) throw new UserError("No player has this wallet yet. Pick your five first, then link it from your profile.", 404);
  const token = randomBytes(24).toString("base64url");
  db().prepare("UPDATE players SET token_hash = ? WHERE id = ?").run(hashOf(token), player.id);
  await setCookie(token);
  return player;
}

// A wallet that proved itself before its player exists: a newcomer who connects first and picks after. It is held for
// an hour against a cookie on their browser and linked when their first squad creates the player.
const HELD = "lb_wallet";
const HELD_SECONDS = 3600;
type Held = { address: string; expires: number };
// ponytail: in memory, on `globalThis` because Next loads this module more than once; a restart means connecting again.
const held: Map<string, Held> = ((globalThis as { heldWallets?: Map<string, Held> }).heldWallets ??= new Map());

async function holdWallet(address: string) {
  const t = now();
  for (const [k, v] of held) if (v.expires < t) held.delete(k);
  const token = randomBytes(18).toString("base64url");
  held.set(token, { address, expires: t + HELD_SECONDS });
  (await cookies()).set(HELD, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: HELD_SECONDS, path: "/" });
}

/** The wallet this browser connected before it had a player, if it is still held. */
export async function heldWallet(): Promise<string | null> {
  const token = (await cookies()).get(HELD)?.value;
  const hit = token ? held.get(token) : undefined;
  return hit && hit.expires >= now() ? hit.address : null;
}

/** Forget the held wallet once it has been linked. Only callable from a server action or route handler. */
export async function dropHeldWallet() {
  const jar = await cookies();
  const token = jar.get(HELD)?.value;
  if (token) held.delete(token);
  jar.delete(HELD);
}

/**
 * A proven wallet: linked to the player signed in here; or this browser signed in as the player who owns it; or, when
 * nobody owns it yet, held for the player this browser is about to create ("ready").
 */
export async function settleWallet(address: string): Promise<{ done: "linked" | "signed-in" | "ready"; nickname: string }> {
  const player = await currentPlayer();
  if (player) {
    linkWallet(player.id, address);
    return { done: "linked", nickname: player.nickname };
  }
  if (!db().prepare("SELECT 1 FROM players WHERE wallet = ?").get(address)) {
    await holdWallet(address);
    return { done: "ready", nickname: "" };
  }
  return { done: "signed-in", nickname: (await signInWithWallet(address)).nickname };
}

/** The signed-in player, or a 401 the client can act on. */
export async function requirePlayer(): Promise<Player> {
  const player = await currentPlayer();
  if (!player) throw new UserError("Pick a nickname first.", 401);
  return player;
}

export function cleanNickname(raw: unknown): string {
  // Letters, digits, spaces and a few marks. No control characters, and nothing that could pass for markup.
  const name = String(raw ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 20) throw new UserError("Choose a nickname of 2 to 20 characters.");
  if (!/^[\p{L}\p{N} ._'-]+$/u.test(name)) throw new UserError("Use only letters, numbers, spaces, dots, dashes and apostrophes in a nickname.");
  return name;
}

async function setCookie(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
}

/**
 * Write a new player and return the token for their cookie. Run it inside the same transaction as whatever the player
 * came to do, then call `signIn`, so a refused first save leaves no player behind and no nickname used up.
 */
export function insertPlayer(nickname: unknown): { player: Player; token: string } {
  const token = randomBytes(24).toString("base64url");
  const player = { id: randomBytes(8).toString("hex"), nickname: cleanNickname(nickname) };
  try {
    db().prepare("INSERT INTO players (id, nickname, token_hash, created_at) VALUES (?, ?, ?, ?)").run(player.id, player.nickname, hashOf(token), now());
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) throw new UserError("That nickname is taken. Try another.", 409);
    throw e;
  }
  return { player, token };
}

export const signIn = (token: string) => setCookie(token);

/** Create a player and sign this device in. Only callable from a server action or route handler. */
export async function createPlayer(nickname: unknown): Promise<Player> {
  const { player, token } = insertPlayer(nickname);
  await signIn(token);
  return player;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TRANSFER_SECONDS = 15 * 60;

/** A one-use code, valid for 15 minutes, that signs the same player in on another device. */
export function transferCode(playerId: string): { code: string; expires_at: number } {
  const code = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  const expires = now() + TRANSFER_SECONDS;
  const d = db();
  d.prepare("DELETE FROM transfers WHERE player_id = ? OR expires_at < ?").run(playerId, now());
  d.prepare("INSERT INTO transfers (code_hash, player_id, expires_at) VALUES (?, ?, ?)").run(hashOf(code), playerId, expires);
  return { code, expires_at: expires };
}

/** Spend a transfer code on this device. The old device stops being signed in, so a code cannot quietly clone a player. */
export async function claimTransfer(code: unknown): Promise<Player> {
  const d = db();
  const key = hashOf(String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
  const row = d.prepare("DELETE FROM transfers WHERE code_hash = ? AND expires_at >= ? RETURNING player_id").get(key, now()) as { player_id: string } | undefined;
  if (!row) throw new UserError("That code is wrong or has expired.", 404);
  const token = randomBytes(24).toString("base64url");
  d.prepare("UPDATE players SET token_hash = ? WHERE id = ?").run(hashOf(token), row.player_id);
  await setCookie(token);
  return d.prepare("SELECT id, nickname FROM players WHERE id = ?").get(row.player_id) as Player;
}
