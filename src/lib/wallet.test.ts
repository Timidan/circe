// Signing in with Solana is a trust boundary: a signature from the right key passes, anything else fails.
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { base58, signedBy } from "./wallet.ts";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const toBase58 = (bytes: Uint8Array) => {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let out = "";
  while (n > BigInt(0)) {
    out = ALPHABET[Number(n % BigInt(58))] + out;
    n /= BigInt(58);
  }
  for (const b of bytes) if (b === 0) out = "1" + out; else break;
  return out;
};

test("a wallet's signature over the message passes; another message or another key fails", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const address = toBase58(raw);
  assert.deepEqual(base58(address), new Uint8Array(raw));

  const message = "localhost wants you to sign in with your Solana account";
  const signature = sign(null, Buffer.from(message), privateKey);
  assert.equal(signedBy(address, message, signature), true);
  assert.equal(signedBy(address, message + ".", signature), false);
  const other = generateKeyPairSync("ed25519");
  assert.equal(signedBy(toBase58(other.publicKey.export({ format: "der", type: "spki" }).subarray(-32)), message, signature), false);
});
