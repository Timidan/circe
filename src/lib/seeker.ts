import { PublicKey } from "@solana/web3.js";
import { UserError, db, now } from "./db.ts";

// Whether a player's linked wallet holds a Seeker Genesis Token, the soulbound token every Seeker phone mints once.
// It gates Seeker leagues: one phone, one seat. The check is a port of Solana Mobile's own @solana-mobile/skr-genesis-token
// (the app uses that package): a Token-2022 mint whose group-member and metadata-pointer extensions both name the SGT
// group. Read only, on mainnet whatever network circe seals on.

const MAINNET = process.env.SOLANA_MAINNET_RPC_URL ?? "https://api.mainnet-beta.solana.com";
const SGT_GROUP = "GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
/** A day: holding a Genesis Token rarely changes, and the public RPC should not be asked on every join. */
const FRESH_SECONDS = 86_400;

export const SEEKER_ONLY = "This league is only for Seeker owners. Sign in with the wallet that holds your Seeker Genesis Token, then try again.";

const address = (bytes: Uint8Array) => new PublicKey(bytes).toBase58();

/** True when a Token-2022 mint's raw data describes a Seeker Genesis Token. */
export function isGenesisMint(data: Uint8Array): boolean {
  // Byte 165 is the account type of a mint with extensions (1 = mint); TLV entries start at 166.
  if (data.length < 166 || data[165] !== 1) return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let group: string | undefined;
  let member = false;
  let pointer: string | undefined;
  for (let at = 166; at + 4 <= data.length; ) {
    const kind = view.getUint16(at, true);
    const length = view.getUint16(at + 2, true);
    const start = at + 4;
    if (kind === 0 || start + length > data.length) break;
    // 18 MetadataPointer: authority, metadata address. 23 TokenGroupMember: mint, group, member number.
    if (kind === 18 && length === 64) pointer = address(data.subarray(start + 32, start + 64));
    if (kind === 23 && length === 72) {
      group = address(data.subarray(start + 32, start + 64));
      member = true;
    }
    at = start + length;
  }
  return member && group === SGT_GROUP && pointer === SGT_GROUP;
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(MAINNET, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8_000),
  });
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (!res.ok || json.error || json.result === undefined) throw new Error(`Solana ${method}: ${json.error?.message ?? res.status}`);
  return json.result;
}

/** Whether `owner` holds a Seeker Genesis Token. Throws when mainnet does not answer. */
export async function holdsGenesisToken(owner: string): Promise<boolean> {
  type Accounts = { value: { account: { data: { parsed: { info: { mint: string; tokenAmount: { amount: string } } } } } }[] };
  const held = await rpc<Accounts>("getTokenAccountsByOwner", [owner, { programId: TOKEN_2022 }, { encoding: "jsonParsed" }]);
  const mints = [...new Set(held.value.map((a) => a.account.data.parsed.info).filter((i) => i.tokenAmount.amount !== "0").map((i) => i.mint))];
  for (let i = 0; i < mints.length; i += 100) {
    const batch = await rpc<{ value: ({ owner: string; data: [string, string] } | null)[] }>("getMultipleAccounts", [mints.slice(i, i + 100), { encoding: "base64" }]);
    if (batch.value.some((a) => a?.owner === TOKEN_2022 && isGenesisMint(Buffer.from(a.data[0], "base64")))) return true;
  }
  return false;
}

/**
 * Check again whether a player's wallet holds a Genesis Token, when unknown or a day old, and keep the answer. When
 * mainnet does not answer, the last answer stands (or stays unknown), so a Seeker league join fails closed.
 */
export async function refreshSeeker(playerId: string): Promise<void> {
  const p = db().prepare("SELECT wallet, seeker_at FROM players WHERE id = ?").get(playerId) as { wallet: string | null; seeker_at: number | null } | undefined;
  if (!p?.wallet || (p.seeker_at && now() - p.seeker_at < FRESH_SECONDS)) return;
  const yes = await holdsGenesisToken(p.wallet).catch(() => null);
  if (yes != null) markSeeker(playerId, yes);
}

export const markSeeker = (playerId: string, yes: boolean) =>
  db().prepare("UPDATE players SET seeker = ?, seeker_at = ? WHERE id = ?").run(yes ? 1 : 0, now(), playerId);

/** Refuse a player who is not a checked Seeker owner, saying what to do. Synchronous, so it runs inside a join's transaction. */
export function assertSeeker(playerId: string): void {
  const p = db().prepare("SELECT wallet, seeker FROM players WHERE id = ?").get(playerId) as { wallet: string | null; seeker: number | null } | undefined;
  if (p?.seeker === 1) return;
  if (p?.wallet && p.seeker == null) throw new UserError("circe could not check your Seeker Genesis Token just now. Try again in a minute.", 503);
  throw new UserError(SEEKER_ONLY, 403);
}
