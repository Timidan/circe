// Signing in from a phone, with the wallet's side played here: Phantom's deeplinks (encrypted replies must open) and the
// phone wallet's one-trip sign-in (it writes the message itself). Only the wallet's own signature on a fresh nonce passes.
process.env.DATABASE_FILE = ":memory:";

import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import nacl from "tweetnacl";

const { base58, proveSignIn, signInInput, toBase58 } = await import("./wallet.ts");
const { phantomConnected, phantomSigned, phantomTake, startPhantom } = await import("./phantom.ts");

const app = nacl.box.keyPair();
const wallet = generateKeyPairSync("ed25519");
const address = toBase58(wallet.publicKey.export({ format: "der", type: "spki" }).subarray(-32));

/** Start a sign-in, connect as `address`, and return the message Phantom is asked to sign, with a way to reply. */
function connect() {
  const { id, url } = startPhantom("https://circe.test", "/me");
  const dapp = base58(new URL(url).searchParams.get("dapp_encryption_public_key")!)!;
  const seal = (o: object) => {
    const nonce = nacl.randomBytes(24);
    return { nonce: toBase58(nonce), data: toBase58(nacl.box(Buffer.from(JSON.stringify(o)), nonce, dapp, app.secretKey)) };
  };
  const next = phantomConnected(id, { phantom_encryption_public_key: toBase58(app.publicKey), ...seal({ public_key: address, session: "s1" }) }, "https://circe.test", "circe.test");
  const ask = new URL(next.url).searchParams;
  const asked = JSON.parse(Buffer.from(nacl.box.open(base58(ask.get("payload")!)!, base58(ask.get("nonce")!)!, dapp, app.secretKey)!).toString());
  assert.equal(asked.session, "s1");
  return { id, message: base58(asked.message)!, reply: (signature: Uint8Array) => phantomSigned(id, seal({ signature: toBase58(signature) })) };
}

test("a sign-in through Phantom's links proves the wallet once; another key's signature fails", () => {
  const { id, message, reply } = connect();
  assert.match(Buffer.from(message).toString(), /Sign in to circe/);
  assert.equal(phantomTake(id), null);
  const signature = sign(null, message, wallet.privateKey);
  reply(signature);
  assert.deepEqual(phantomTake(id), { address, back: "/me" });
  assert.equal(phantomTake(id), null);
  assert.throws(() => reply(signature), /expired/);

  const other = connect();
  assert.throws(() => other.reply(sign(null, other.message, generateKeyPairSync("ed25519").privateKey)), /does not match/);
});

test("a sign-in message the wallet writes passes once, and only for our host", () => {
  const signed = (domain: string, nonce: string) => {
    const m = Buffer.from(`${domain} wants you to sign in with your Solana account:\n${address}\n\nSign in to circe.\n\nURI: https://${domain}\nVersion: 1\nNonce: ${nonce}\nIssued At: 2026-12-05T06:00:00.000Z`);
    return [m, sign(null, m, wallet.privateKey)] as const;
  };
  assert.throws(() => proveSignIn(address, ...signed("evil.test", signInInput("circe.test").nonce)), /different message/);
  const { nonce } = signInInput("circe.test");
  assert.equal(proveSignIn(address, ...signed("circe.test", nonce)), address);
  assert.throws(() => proveSignIn(address, ...signed("circe.test", nonce)), /expired/);
});
