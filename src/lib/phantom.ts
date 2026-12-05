import { randomBytes } from "node:crypto";
import nacl from "tweetnacl";
import { UserError, now } from "./db.ts";
import { base58, challenge, prove, toBase58 } from "./wallet.ts";

// Sign in with Phantom from any phone browser, through Phantom's own links instead of a wallet inside the page.
// Two trips to the app: connect (Phantom says which wallet), then sign (Phantom signs the usual challenge).
// Phantom encrypts its replies to a key made for this one sign-in (x25519 and XSalsa20-Poly1305, NaCl's box).
// Phantom sends the player back to the phone's default browser, which may not be the one they started in, so the
// sign-in in progress is kept here, not in the page. A cookie marks the browser that started it, and only that browser
// finishes it: straight away if Phantom came back to it, or when the player returns to it (`phantomTake`).

const PHANTOM = "https://phantom.com/ul/v1";
const FLOW_SECONDS = 600;
/** The cookie naming the Phantom sign-in this browser started. */
export const PHANTOM_COOKIE = "lb_phantom";
type Flow = { secret: Uint8Array; back: string; expires: number; shared?: Uint8Array; address?: string; proven?: string };
// ponytail: in memory for 10 minutes; a restart in the middle of a sign-in means tapping Phantom again.
// On `globalThis` because Next loads a separate copy of this module for route handlers; there is one server process.
const flows: Map<string, Flow> = ((globalThis as { phantomFlows?: Map<string, Flow> }).phantomFlows ??= new Map());

export const originOf = (host: string) => (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http://" : "https://") + host;

/** A new sign-in and Phantom's connect link for it. `back` is where to land at the end. */
export function startPhantom(origin: string, back: string): { id: string; url: string } {
  const t = now();
  for (const [id, f] of flows) if (f.expires < t) flows.delete(id);
  const id = randomBytes(16).toString("base64url");
  const keys = nacl.box.keyPair();
  flows.set(id, { secret: keys.secretKey, back: /^\/(?![/\\])/.test(back) ? back : "/app", expires: t + FLOW_SECONDS });
  const q = new URLSearchParams({
    app_url: origin,
    dapp_encryption_public_key: toBase58(keys.publicKey),
    redirect_link: `${origin}/wallet/phantom/${id}`,
    cluster: "mainnet-beta",
  });
  return { id, url: `${PHANTOM}/connect?${q}` };
}

function flowOf(id: string): Flow {
  const flow = flows.get(id);
  if (!flow || flow.expires < now()) throw new UserError("That sign-in has expired.", 410);
  return flow;
}

function decrypt(data: unknown, nonce: unknown, shared: Uint8Array): Record<string, string> {
  const box = base58(String(data ?? ""));
  const n = base58(String(nonce ?? ""));
  const plain = box && n?.length === nacl.box.nonceLength ? nacl.box.open.after(box, n, shared) : null;
  if (!plain) throw new UserError("Phantom's reply could not be read.");
  return JSON.parse(Buffer.from(plain).toString("utf8"));
}

/** Phantom's reply to connect. Returns the wallet and the link that asks Phantom to sign this wallet's challenge. */
export function phantomConnected(id: string, reply: Record<string, string | undefined>, origin: string, host: string) {
  const flow = flowOf(id);
  const theirs = base58(reply.phantom_encryption_public_key ?? "");
  if (theirs?.length !== nacl.box.publicKeyLength) throw new UserError("Phantom's reply could not be read.");
  const shared = nacl.box.before(theirs, flow.secret);
  const { public_key, session } = decrypt(reply.data, reply.nonce, shared);
  const message = challenge(public_key, host);
  Object.assign(flow, { shared, address: public_key });
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const payload = JSON.stringify({ message: toBase58(Buffer.from(message, "utf8")), session, display: "utf8" });
  const q = new URLSearchParams({
    dapp_encryption_public_key: toBase58(nacl.box.keyPair.fromSecretKey(flow.secret).publicKey),
    nonce: toBase58(nonce),
    redirect_link: `${origin}/wallet/phantom/${id}/signed`,
    payload: toBase58(nacl.box.after(Buffer.from(payload, "utf8"), nonce, shared)),
  });
  return { address: public_key, url: `${PHANTOM}/signMessage?${q}` };
}

/** Phantom's reply to signMessage. Proves the wallet (spending its challenge) and keeps it for the browser that started. */
export function phantomSigned(id: string, reply: Record<string, string | undefined>) {
  const flow = flowOf(id);
  if (!flow.shared || !flow.address) throw new UserError("That sign-in has expired.", 410);
  const signature = base58(String(decrypt(reply.data, reply.nonce, flow.shared).signature ?? "")) ?? new Uint8Array();
  flow.proven = prove(flow.address, Buffer.from(signature).toString("base64"));
}

/** The proven wallet of a finished sign-in and where to go next, handed out once. Call it only for the browser that started. */
export function phantomTake(id: string): { address: string; back: string } | null {
  const flow = flows.get(id);
  if (!flow?.proven) return null;
  flows.delete(id);
  return { address: flow.proven, back: flow.back };
}

/** What the return page says when the sign-in stops, by a short code that is safe to put in a URL. */
export const PHANTOM_FAILS: Record<string, string> = {
  rejected: "You closed the request in Phantom. Nothing was signed.",
  expired: "That sign-in has expired.",
  taken: "This wallet is already linked to another player.",
  none: "No player has this wallet yet. Pick your five first, then link it from your profile.",
  failed: "Phantom stopped before signing.",
};
export const failOf = (e: unknown) =>
  (e instanceof UserError && ({ 410: "expired", 409: "taken", 404: "none" } as Record<number, string>)[e.status]) || "failed";
// Phantom's code for a request the person turned down.
export const replyFail = (code: string) => (code === "4001" ? "rejected" : "failed");
