import { SITE } from "./brand.ts";
import { UserError, db, now } from "./db.ts";
import { rpcUrl } from "./seal.ts";
import { seasonOf } from "./config.ts";

// A trophy, minted to the winner's own wallet on Solana as a Metaplex Core asset, when they tap Mint. Minting is the
// player's choice because it publishes their nickname next to their wallet address. The server's Solana key pays (on
// devnet, nothing), never the player, and nothing here runs in the weekly job: a failed mint touches no score or seal.

const CORE = "CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d";
const SYSTEM = "11111111111111111111111111111111";
/** Mints per day across circe, so a bug or a flood cannot drain the key that pays for the weekly seals. */
const DAILY_CAP = 100;

type Row = { player_id: string; round_id: number; league_id: string; kind: "week" | "season"; points: number; mint: string | null; tx: string | null; league: string | null; nickname: string; wallet: string | null };

const rowOf = (where: string, ...args: (string | number)[]) =>
  db()
    .prepare(
      `SELECT t.player_id, t.round_id, t.league_id, t.kind, t.points, t.mint, t.tx, l.name AS league, p.nickname, p.wallet
       FROM trophies t JOIN players p ON p.id = t.player_id LEFT JOIN leagues l ON l.id = t.league_id WHERE ${where}`,
    )
    .get(...args) as Row | undefined;

/** A trophy's name and story, as its metadata says it and as the pages say it. */
export function trophyTitle(t: Pick<Row, "kind" | "round_id" | "league">): string {
  return `${t.kind === "season" ? `Season ${seasonOf(t.round_id)}` : `Week ${t.round_id}`} winner, ${t.league ?? "all of circe"}`;
}

/** The JSON a wallet or explorer reads for a minted trophy, by its asset address. Null for an address circe never minted. */
export function trophyMetadata(asset: string) {
  const t = rowOf("t.mint = ?", asset);
  if (!t) return null;
  return {
    name: `circe ${t.kind === "season" ? `season ${seasonOf(t.round_id)}` : `week ${t.round_id}`} winner`,
    symbol: "CIRCE",
    description: `${t.nickname}: ${trophyTitle(t)}, with ${t.points.toFixed(1)} points. Every week's entries and results are sealed on Solana.`,
    image: `${SITE}/trophy.png`,
    external_url: `${SITE}/p/${encodeURIComponent(t.nickname)}`,
    attributes: [
      { trait_type: "Kind", value: t.kind === "season" ? "Season" : "Week" },
      { trait_type: t.kind === "season" ? "Season" : "Week", value: t.kind === "season" ? seasonOf(t.round_id) : t.round_id },
      { trait_type: "League", value: t.league ?? "All of circe" },
      { trait_type: "Points", value: Number(t.points.toFixed(1)) },
    ],
  };
}

/** Borsh string: a little-endian u32 length, then the UTF-8 bytes. */
function str(s: string): Uint8Array {
  const bytes = new TextEncoder().encode(s);
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, bytes.length, true);
  out.set(bytes, 4);
  return out;
}

type Key = import("@solana/web3.js").PublicKey;

/**
 * Metaplex Core CreateV1 (instruction 0), laid out from its IDL: data state AccountState (0), name, uri, no plugins.
 * The payer is also the authority, and so the update authority; a missing optional account is the program's own id.
 */
export async function createAsset(payer: Key, asset: Key, owner: Key, name: string, uri: string) {
  const { PublicKey, TransactionInstruction } = await import("@solana/web3.js");
  const core = new PublicKey(CORE);
  return new TransactionInstruction({
    programId: core,
    keys: [
      { pubkey: asset, isSigner: true, isWritable: true },
      { pubkey: core, isSigner: false, isWritable: false }, // collection: none
      { pubkey: payer, isSigner: true, isWritable: false }, // authority
      { pubkey: payer, isSigner: true, isWritable: true }, // payer
      { pubkey: owner, isSigner: false, isWritable: false }, // owner: the winner
      { pubkey: core, isSigner: false, isWritable: false }, // update authority: the authority
      { pubkey: new PublicKey(SYSTEM), isSigner: false, isWritable: false },
      { pubkey: core, isSigner: false, isWritable: false }, // log wrapper: none
    ],
    data: new Uint8Array([0, 0, ...str(name), ...str(uri), 0]),
  });
}

// ponytail: one mint at a time per trophy in this process, so a double tap cannot mint twice. A second server would
// need a lock in the database.
const minting = new Set<string>();

/** Mint one of a player's trophies to their linked wallet. Returns the asset address; minting twice returns the first. */
export async function mintTrophy(playerId: string, roundId: number, leagueId: string, kind: string): Promise<{ mint: string; tx: string | null }> {
  const t = rowOf("t.player_id = ? AND t.round_id = ? AND t.league_id = ? AND t.kind = ?", playerId, roundId, leagueId, kind);
  if (!t) throw new UserError("You do not have that trophy.", 404);
  if (t.mint) return { mint: t.mint, tx: t.tx };
  if (!t.wallet) throw new UserError("Link a wallet first: the trophy is minted to it.", 400);
  const key = process.env.SOLANA_SEAL_KEY;
  if (!key) throw new UserError("Minting is not set up on this server.", 503);
  const today = (db().prepare("SELECT COUNT(*) AS n FROM trophies WHERE mint IS NOT NULL AND minted_at > ?").get(now() - 86_400) as { n: number }).n;
  if (today >= DAILY_CAP) throw new UserError("Trophy minting is paused for today. Try again tomorrow.", 429);
  const lock = `${playerId}:${roundId}:${leagueId}:${kind}`;
  if (minting.has(lock)) throw new UserError("Already minting this trophy.", 409);
  minting.add(lock);
  try {
    const { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction } = await import("@solana/web3.js");
    const payer = await Keypair.fromSecretKey(Uint8Array.from(JSON.parse(key) as number[]));
    const asset = await Keypair.generate();
    const address = asset.publicKey.toBase58();
    const instruction = await createAsset(payer.publicKey, asset.publicKey, new PublicKey(t.wallet), `circe ${t.kind} ${t.round_id} winner`, `${SITE}/api/trophies/${address}`);
    // Recorded before sending, so the metadata route answers as soon as an explorer asks.
    db().prepare("UPDATE trophies SET mint = ?, minted_at = ? WHERE player_id = ? AND round_id = ? AND league_id = ? AND kind = ? AND mint IS NULL").run(address, now(), playerId, roundId, leagueId, kind);
    let timer: NodeJS.Timeout | undefined;
    try {
      const tx = await Promise.race([
        sendAndConfirmTransaction(new Connection(rpcUrl(), "confirmed"), new Transaction().add(instruction), [payer, asset]),
        new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("the Solana RPC did not answer in 60 seconds")), 60_000))),
      ]).finally(() => clearTimeout(timer));
      db().prepare("UPDATE trophies SET tx = ? WHERE mint = ?").run(tx, address);
      return { mint: address, tx };
    } catch (e) {
      db().prepare("UPDATE trophies SET mint = NULL, minted_at = NULL WHERE mint = ?").run(address);
      console.error("[mint]", e);
      throw new UserError("Solana did not confirm the mint. Try again in a minute.", 502);
    }
  } finally {
    minting.delete(lock);
  }
}
