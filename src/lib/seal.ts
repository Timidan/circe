import { db } from "./db.ts";
import { merkleProof, verifyProof, type Step } from "./merkle.ts";
import { fingerprint, getRound, sealedText, squadById, squads, type Round } from "./rounds.ts";

// Publishing a round's fingerprint on Solana, and showing a player that their squad is under it.

const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const rpcUrl = () => process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

/** The Solana network the seals are written to, as a word for the header and the timeline. Mainnet needs no word. */
export const networkName = () => {
  const rpc = rpcUrl();
  return /devnet/.test(rpc) ? "Devnet" : /testnet/.test(rpc) ? "Testnet" : /mainnet/.test(rpc) ? null : "Local chain";
};

/** A link to a transaction on Solana Explorer, on the cluster the seal was sent to. */
export function explorerUrl(signature: string, kind: "tx" | "address" = "tx"): string {
  const rpc = rpcUrl();
  const cluster = /devnet/.test(rpc) ? "?cluster=devnet" : /testnet/.test(rpc) ? "?cluster=testnet" : /mainnet/.test(rpc) ? "" : `?cluster=custom&customUrl=${encodeURIComponent(rpc)}`;
  return `https://explorer.solana.com/${kind}/${signature}${cluster}`;
}

/** Rounds whose entries or results have a fingerprint but no transaction yet. */
export const unsealed = () =>
  db()
    .prepare("SELECT * FROM rounds WHERE status != 'open' AND ((seal_root IS NOT NULL AND seal_tx IS NULL) OR (results_root IS NOT NULL AND results_tx IS NULL)) ORDER BY id")
    .all() as unknown as Round[];

/**
 * Write a round's fingerprints to Solana as memos and store the transaction signatures: the entries at the deadline,
 * the results once the week is final. Returns what was sealed; nothing when no signing key is configured.
 * ponytail: if the process dies between sending and storing, the next call sends a second identical memo. Harmless and rare.
 */
export async function sealRound(round: Round): Promise<("entries" | "results")[]> {
  const done: ("entries" | "results")[] = [];
  if (round.seal_root && !round.seal_tx) {
    const signature = await sendMemo(`circe round ${round.id}: ${round.seal_count} squads, root ${round.seal_root}`);
    if (!signature) return done;
    db().prepare("UPDATE rounds SET seal_tx = ? WHERE id = ? AND seal_tx IS NULL").run(signature, round.id);
    done.push("entries");
  }
  if (round.results_root && !round.results_tx) {
    const signature = await sendMemo(`circe round ${round.id} results: ${round.results_count} squads, root ${round.results_root}`);
    if (!signature) return done;
    db().prepare("UPDATE rounds SET results_tx = ? WHERE id = ? AND results_tx IS NULL").run(signature, round.id);
    done.push("results");
  }
  return done;
}

/** The one place a memo is sent from. Null when no signing key is configured. */
async function sendMemo(memo: string): Promise<string | null> {
  const key = process.env.SOLANA_SEAL_KEY;
  if (!key) return null;
  const { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } = await import("@solana/web3.js");
  // v3 of the library: keypairs are created asynchronously and instruction data is a plain byte array.
  const payer = await Keypair.fromSecretKey(Uint8Array.from(JSON.parse(key) as number[]));
  const instruction = new TransactionInstruction({
    programId: new PublicKey(MEMO_PROGRAM),
    keys: [{ pubkey: payer.publicKey, isSigner: true, isWritable: false }],
    data: new TextEncoder().encode(memo),
  });
  // The engine runs one step at a time, so an RPC that never answers would stop the whole game. Give up and try again next step.
  let timer: NodeJS.Timeout | undefined;
  const signature = await Promise.race([
    sendAndConfirmTransaction(new Connection(rpcUrl(), "confirmed"), new Transaction().add(instruction), [payer]),
    new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("the Solana RPC did not answer in 90 seconds")), 90_000))),
  ]).finally(() => clearTimeout(timer));
  return signature;
}

export type Proof = {
  round: number; root: string | null; squads: number | null; transaction: string | null; rpc: string;
  /** The squad's fingerprint: the SHA-256 of `sealed`. */
  leaf: string;
  /** Sibling hashes from the leaf up to the root. Hash each pair as raw bytes, the `left` one first. */
  path: Step[];
  matches: boolean;
  /** The exact text that was hashed, salt included. */
  sealed: string;
};

/**
 * Everything needed to check one squad against the published fingerprint, by hand or in a browser.
 * Returns null before the deadline: until then the salt must stay private, or the squad could be guessed.
 */
export function proofFor(squadId: string): Proof | null {
  const squad = squadById(squadId);
  const round = squad && getRound(squad.round_id);
  if (!squad || !round || round.status === "open") return null;
  const leaves = squads(round.id).map((s) => s.hash);
  const path = merkleProof(leaves, squad.hash) ?? [];
  return {
    round: round.id, root: round.seal_root, squads: round.seal_count, transaction: round.seal_tx, rpc: rpcUrl(),
    leaf: squad.hash, path, sealed: sealedText(round.id, squad.player_id, squad, squad.salt),
    matches: fingerprint(round.id, squad.player_id, squad, squad.salt) === squad.hash && round.seal_root != null && verifyProof(squad.hash, path, round.seal_root),
  };
}
