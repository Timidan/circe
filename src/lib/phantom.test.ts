// Phantom's side of its deeplinks, played here: its encrypted replies must open, and only the wallet's own signature passes.
process.env.DATABASE_FILE = ":memory:";

import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import nacl from "tweetnacl";

const { base58, toBase58 } = await import("./wallet.ts");
const { phantomConnected, phantomSigned, startPhantom } = await import("./phantom.ts");

const app = nacl.box.keyPair();
const wallet = generateKeyPairSync("ed25519");
const address = toBase58(wallet.publicKey.export({ format: "der", type: "spki" }).subarray(-32));

/** Start a sign-in, connect as `address`, and return the message Phantom is asked to sign, with a way to reply. */
function connect() {
  const link = new URL(startPhantom("https://circe.test", null, "/me")).searchParams;
  const dapp = base58(link.get("dapp_encryption_public_key")!)!;
  const id = link.get("redirect_link")!.split("/").at(-1)!;
  const seal = (o: object) => {
    const nonce = nacl.randomBytes(24);
    return { nonce: toBase58(nonce), data: toBase58(nacl.box(Buffer.from(JSON.stringify(o)), nonce, dapp, app.secretKey)) };
  };
  const next = phantomConnected(id, { phantom_encryption_public_key: toBase58(app.publicKey), ...seal({ public_key: address, session: "s1" }) }, "https://circe.test", "circe.test");
  const ask = new URL(next.url).searchParams;
  const asked = JSON.parse(Buffer.from(nacl.box.open(base58(ask.get("payload")!)!, base58(ask.get("nonce")!)!, dapp, app.secretKey)!).toString());
  assert.equal(asked.session, "s1");
  return { message: base58(asked.message)!, reply: (signature: Uint8Array) => phantomSigned(id, seal({ signature: toBase58(signature) })) };
}

test("a sign-in through Phantom's links proves the wallet once; another key's signature fails", () => {
  const { message, reply } = connect();
  assert.match(Buffer.from(message).toString(), /Sign in to circe/);
  const signature = sign(null, message, wallet.privateKey);
  assert.deepEqual(reply(signature), { address, starter: null, back: "/me" });
  assert.throws(() => reply(signature), /expired/);

  const other = connect();
  assert.throws(() => other.reply(sign(null, other.message, generateKeyPairSync("ed25519").privateKey)), /does not match/);
});
