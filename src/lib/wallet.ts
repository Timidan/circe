import { createPublicKey, randomBytes, verify } from "node:crypto";
import { cgNow } from "./coingecko.ts";
import { UserError, db, now } from "./db.ts";

// Sign in with Solana. The server writes a message with a one-time nonce; the player's wallet signs it; the server
// checks the signature against the address. No transaction is sent and nothing is paid. Keys never leave the wallet.

const CHALLENGE_SECONDS = 600;
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Base58 to bytes, or null if the text is not base58. */
export function base58(text: string): Uint8Array | null {
  const [B58, B256, ZERO] = [BigInt(58), BigInt(256), BigInt(0)];
  let n = ZERO;
  for (const ch of text) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    n = n * B58 + BigInt(v);
  }
  const out: number[] = [];
  while (n > ZERO) {
    out.unshift(Number(n % B256));
    n /= B256;
  }
  for (const ch of text) {
    if (ch !== "1") break;
    out.unshift(0);
  }
  return Uint8Array.from(out);
}

/** Bytes to base58. */
export function toBase58(bytes: Uint8Array): string {
  let n = BigInt("0x0" + Buffer.from(bytes).toString("hex"));
  let out = "";
  while (n > BigInt(0)) {
    out = ALPHABET[Number(n % BigInt(58))] + out;
    n /= BigInt(58);
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

/** A Solana address is the base58 form of a 32-byte ed25519 public key. */
export function publicKeyOf(address: unknown): Uint8Array {
  const bytes = typeof address === "string" && address.length >= 32 && address.length <= 44 ? base58(address) : null;
  if (!bytes || bytes.length !== 32) throw new UserError("That is not a Solana address.");
  return bytes;
}

// The fixed DER prefix that wraps a raw 32-byte ed25519 key as SubjectPublicKeyInfo.
const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");

/** Whether `signature` is the wallet's signature over `message`. */
export function signedBy(address: string, message: string | Uint8Array, signature: Uint8Array): boolean {
  if (signature.length !== 64) return false;
  const key = createPublicKey({ key: Buffer.concat([SPKI_ED25519, publicKeyOf(address)]), format: "der", type: "spki" });
  return verify(null, typeof message === "string" ? Buffer.from(message, "utf8") : message, key, signature);
}

const STATEMENT = "Sign in to circe with this wallet. Signing is free and sends no transaction.";

/**
 * One trip to a phone wallet: the wallet connects and signs in one approval, writing the Sign In With Solana message
 * itself from these fields. The nonce is kept, with the host it was issued for, until `proveSignIn` spends it.
 */
export function signInInput(host: string) {
  const t = now();
  const nonce = randomBytes(12).toString("hex");
  const d = db();
  d.prepare("DELETE FROM wallet_challenges WHERE expires_at < ?").run(t);
  d.prepare("INSERT INTO wallet_challenges (address, message, expires_at) VALUES (?, ?, ?)").run(`nonce:${nonce}`, host, t + CHALLENGE_SECONDS);
  return { domain: host, statement: STATEMENT, uri: `https://${host}`, version: "1", nonce, issuedAt: new Date(t * 1000).toISOString() };
}

/** Check a message the wallet wrote for `signInInput`: our host, this address, one of our nonces (spent here), its signature. */
export function proveSignIn(address: unknown, signedMessage: Uint8Array, signature: Uint8Array): string {
  publicKeyOf(address);
  const text = Buffer.from(signedMessage).toString("utf8");
  const nonce = /^Nonce: (\S+)$/m.exec(text)?.[1];
  const row = nonce
    ? (db().prepare("DELETE FROM wallet_challenges WHERE address = ? AND expires_at >= ? RETURNING message").get(`nonce:${nonce}`, now()) as { message: string } | undefined)
    : undefined;
  if (!row) throw new UserError("That request has expired. Try again.", 410);
  const [first, second] = text.split("\n");
  if (first !== `${row.message} wants you to sign in with your Solana account:` || second !== address) throw new UserError("The wallet signed a different message.", 401);
  if (!signedBy(String(address), signedMessage, signature)) throw new UserError("The signature does not match this wallet.", 401);
  return String(address);
}

/** Write the message for this address to sign. It names the site, says what signing does, and carries a one-time nonce. */
export function challenge(address: unknown, host: string): string {
  publicKeyOf(address);
  const t = now();
  const message = [
    `${host} wants you to sign in with your Solana account:`,
    String(address),
    "",
    STATEMENT,
    "",
    `URI: https://${host}`,
    "Version: 1",
    `Nonce: ${randomBytes(12).toString("hex")}`,
    `Issued At: ${new Date(t * 1000).toISOString()}`,
  ].join("\n");
  const d = db();
  d.prepare("DELETE FROM wallet_challenges WHERE expires_at < ?").run(t);
  d.prepare("INSERT OR REPLACE INTO wallet_challenges (address, message, expires_at) VALUES (?, ?, ?)").run(String(address), message, t + CHALLENGE_SECONDS);
  return message;
}

/** Check a signature against the open challenge for this address and spend the challenge. Returns the proven address. */
export function prove(address: unknown, signatureBase64: unknown): string {
  publicKeyOf(address);
  const row = db().prepare("DELETE FROM wallet_challenges WHERE address = ? AND expires_at >= ? RETURNING message").get(String(address), now()) as
    | { message: string }
    | undefined;
  if (!row) throw new UserError("That request has expired. Try again.", 410);
  const signature = Buffer.from(String(signatureBase64 ?? ""), "base64");
  if (!signedBy(String(address), row.message, signature)) throw new UserError("The signature does not match this wallet.", 401);
  return String(address);
}

const NATIVE_SOL = ["11111111111111111111111111111111", "So11111111111111111111111111111111111111112"];
const HELD_SECONDS = 600;
// ponytail: kept in memory only, so a player's holdings are never written down; one entry per linked wallet.
const heldCache = new Map<string, { at: number; ids: Set<string> }>();
type Balance = { address: string; coingecko_coin_id: string | null; value_usd: string | null };

/** The Coingecko ids among a wallet's balances worth $1 or more. Native and wrapped SOL count as the coin "solana". */
export const heldIds = (balances: Balance[]) =>
  new Set(
    balances
      .filter((b) => Number(b.value_usd) >= 1)
      .map((b) => (NATIVE_SOL.includes(b.address) ? "solana" : b.coingecko_coin_id))
      .filter((id): id is string => Boolean(id)),
  );

/**
 * The Coingecko ids of what a linked wallet holds on Solana, $1 or more of each, from Coingecko's wallet balances
 * (top 50 by value). Shown only to the wallet's own player. Null when Coingecko does not answer in time.
 */
export async function heldCoins(address: string): Promise<Set<string> | null> {
  const hit = heldCache.get(address);
  if (hit && now() - hit.at < HELD_SECONDS) return hit.ids;
  const res = await cgNow<{ data?: { attributes?: { balances?: Balance[] } } }>(`/onchain/wallets/${address}/balances?networks=solana`).catch(() => null);
  const balances = res?.data?.attributes?.balances;
  if (!balances) return null;
  const ids = heldIds(balances);
  heldCache.set(address, { at: now(), ids });
  return ids;
}
