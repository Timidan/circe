// Reminders reach only players who have not entered, once per window, and every send carries a token the push
// service can check against our public key.
process.env.DATABASE_FILE = ":memory:";
process.env.LONGBALL_FIRST_DEADLINE = "2000000000";

import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { test } from "node:test";

const { db, setClock } = await import("./db.ts");
const { remind, subscribe, vapid } = await import("./push.ts");

const DEADLINE = 2_000_000_000;
const WEEK = 7 * 86_400;
let clock = DEADLINE - 3 * 3600;
setClock(() => clock);

test("the VAPID token is signed by our key, for the push service's origin", () => {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const header = vapid("https://fcm.googleapis.com/fcm/send/abc", privateKey, "pub");
  const [, token] = header.match(/^vapid t=([^,]+), k=pub$/)!;
  const [head, claims, signature] = token.split(".");
  assert.equal(JSON.parse(Buffer.from(claims, "base64url").toString()).aud, "https://fcm.googleapis.com");
  const ok = verify("sha256", Buffer.from(`${head}.${claims}`), { key: createPublicKey(privateKey), dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"));
  assert.equal(ok, true);
});

test("a player who has not entered is reminded once a day before and once two hours before", async () => {
  db().prepare("INSERT INTO players (id, nickname, token_hash, created_at) VALUES ('p1', 'Ada', 'h1', 0), ('p2', 'Bisi', 'h2', 0)").run();
  subscribe("p1", "https://fcm.googleapis.com/fcm/send/ada");
  subscribe("p2", "https://fcm.googleapis.com/fcm/send/bisi");
  db().prepare("INSERT INTO squads (id, round_id, player_id, picks, captain, salt, hash, created_at, updated_at) VALUES ('s2', 1, 'p2', '{}', 'blue', 's', 'h', 0, 0)").run();
  assert.throws(() => subscribe("p1", "https://127.0.0.1/internal"), /cannot be set up/);

  const sent: string[] = [];
  const send = async (endpoint: string) => (sent.push(endpoint), 201);
  assert.match((await remind(send))[0], /reminded 1 players/);
  assert.deepEqual(await remind(send), []);
  clock = DEADLINE - 3600;
  assert.match((await remind(send))[0], /two hours/);
  assert.deepEqual(sent, ["https://fcm.googleapis.com/fcm/send/ada", "https://fcm.googleapis.com/fcm/send/ada"]);

  // Halftime goes to players who entered the week in play, once, and only in its window on Wednesday evening.
  db().prepare("UPDATE rounds SET status = 'live' WHERE id = 1").run();
  sent.length = 0;
  clock = DEADLINE + WEEK / 2; // Thursday morning: past the window
  assert.deepEqual(await remind(send), []);
  db().prepare("DELETE FROM reminders").run();
  clock = DEADLINE + (WEEK * 3) / 7 + 60;
  assert.match((await remind(send)).join(), /halftime push for round 1 to 1 players/);
  assert.deepEqual(await remind(send), []);
  assert.deepEqual(sent, ["https://fcm.googleapis.com/fcm/send/bisi"]);
});
