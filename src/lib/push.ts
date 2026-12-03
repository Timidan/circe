import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { UserError, db, now, tx } from "./db.ts";
import { ROUND_SECONDS } from "./config.ts";
import { ensureRound, getRound, openRoundId } from "./rounds.ts";

// Deadline reminders by browser push. A push carries no message: it wakes our service worker (public/sw.js), which
// reads the open round and shows the reminder. With no payload there is nothing to encrypt, so all a send needs is
// the VAPID header: a short token signed with our key, which the push service checks against the key the browser
// subscribed with.

const PUBLIC = process.env.VAPID_PUBLIC_KEY ?? ""; // base64url, the 65-byte uncompressed P-256 point
const PRIVATE = process.env.VAPID_PRIVATE_KEY ?? ""; // base64url, the 32-byte secret
// Who push services may contact about our sends. The app's address; never a player's or the owner's email.
const SUBJECT = process.env.VAPID_SUBJECT ?? "https://longball.timidan.xyz";

export const pushKey = PUBLIC;

/** The signing key, built from the raw key pair the env holds. */
export function signingKey(publicKey = PUBLIC, privateKey = PRIVATE): KeyObject {
  const point = Buffer.from(publicKey, "base64url");
  return createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: privateKey, x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33, 65).toString("base64url") },
    format: "jwk",
  });
}

/** The Authorization header for one send: a JWT for the push service's origin, valid for 12 hours. */
export function vapid(endpoint: string, key = signingKey(), publicKey = PUBLIC): string {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })}`;
  const signature = sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `vapid t=${body}.${signature}, k=${publicKey}`;
}

// The server posts to whatever address a browser hands it, so only the big browsers' push services are accepted:
// Google (Chrome and Android, including its older and staging hosts), Firefox, Edge and Safari.
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)$/;

export function subscribe(playerId: string, endpoint: string) {
  let url: URL | null = null;
  try {
    url = new URL(endpoint);
  } catch {}
  if (!url || url.protocol !== "https:" || !PUSH_HOSTS.test(url.hostname) || endpoint.length > 1000) {
    // The host only, never the full address: it is how a browser we do not know yet would show up in the logs.
    console.warn(`push: refused a subscription on ${url?.hostname ?? "an address that is not a URL"}`);
    throw new UserError("Reminders cannot be set up from this browser's notification service. Use Chrome, Firefox, Edge or Safari.");
  }
  db().prepare(
    `INSERT INTO push_subscriptions (endpoint, player_id, created_at) VALUES (?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET player_id = excluded.player_id`,
  ).run(url.href, playerId, now());
}

export function unsubscribe(playerId: string, endpoint: string) {
  db().prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND player_id = ?").run(endpoint, playerId);
}

/** Send one push. Returns the push service's status code; 0 when it could not be reached. */
export type Sender = (endpoint: string, ttl: number) => Promise<number>;

const sendPush: Sender = async (endpoint, ttl) => {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: vapid(endpoint), ttl: String(ttl), urgency: "high" },
    signal: AbortSignal.timeout(10_000),
  });
  return res.status;
};

const DAY = 24 * 3600;
const HOURS = 2 * 3600;

/**
 * Pushes sent from the tick. Before a deadline: once a day before and once two hours before, to players who have not
 * entered the open round. In the week: one halftime push on Wednesday evening, Lagos time, to players who entered the
 * week in play. A push is recorded before it is sent, so a push service that is down never causes a repeat on every
 * tick. Returns lines for the tick's log; none when there was nothing to send.
 */
export async function remind(send: Sender | null = PUBLIC && PRIVATE ? sendPush : null): Promise<string[]> {
  if (!send) return [];
  const lines: string[] = [];
  const open = ensureRound(openRoundId());
  const left = open.starts_at - now();
  const kind = left <= 0 ? null : left <= HOURS ? "hours" : left <= DAY ? "day" : null;
  if (kind) {
    const due = players(open.id, kind, "NOT EXISTS");
    // In the last two hours the day-before reminder is past its point, so it is marked done rather than sent late.
    const line = await deliver(send, open.id, due, kind === "hours" ? ["day", "hours"] : ["day"], left);
    if (line) lines.push(`reminded ${due.length} players about round ${open.id} (${kind === "day" ? "a day" : "two hours"} before): ${line}`);
  }
  // Halftime: three sevenths into the week, which from a Sunday 18:00 deadline is Wednesday 18:00 in Lagos. It is
  // only sent for a 28th of a round after that (6 hours of a real week), so a late sign-up never gets it on Saturday.
  const live = getRound(open.id - 1);
  const half = live && live.starts_at + (ROUND_SECONDS * 3) / 7;
  if (live?.status === "live" && half && now() >= half && now() < half + ROUND_SECONDS / 28) {
    const due = players(live.id, "halftime", "EXISTS");
    // It lives only until the middle of the week: after that the worker would read it as a deadline reminder.
    const line = await deliver(send, live.id, due, ["halftime"], Math.max(60, live.starts_at + ROUND_SECONDS / 2 - now()));
    if (line) lines.push(`halftime push for round ${live.id} to ${due.length} players: ${line}`);
  }
  return lines;
}

/** Subscribed players who have (EXISTS) or have not (NOT EXISTS) a squad in the round, and have not had this push. */
function players(roundId: number, kind: string, entered: "EXISTS" | "NOT EXISTS") {
  return db().prepare(
    `SELECT DISTINCT p.player_id FROM push_subscriptions p
     WHERE ${entered} (SELECT 1 FROM squads s WHERE s.round_id = ? AND s.player_id = p.player_id)
       AND NOT EXISTS (SELECT 1 FROM reminders r WHERE r.round_id = ? AND r.player_id = p.player_id AND r.kind = ?)`,
  ).all(roundId, roundId, kind) as { player_id: string }[];
}

/** Record the pushes as sent, then send them. Returns a summary, or null when nobody was due. */
async function deliver(send: Sender, roundId: number, due: { player_id: string }[], kinds: string[], ttl: number): Promise<string | null> {
  if (!due.length) return null;
  tx(() => {
    const mark = db().prepare("INSERT OR IGNORE INTO reminders (round_id, player_id, kind, sent_at) VALUES (?, ?, ?, ?)");
    for (const { player_id } of due) for (const k of kinds) mark.run(roundId, player_id, k, now());
  });
  // ponytail: one send at a time; send in parallel batches if the player count makes the tick slow.
  let sent = 0;
  let gone = 0;
  const endpoints = db().prepare("SELECT endpoint FROM push_subscriptions WHERE player_id = ?");
  for (const { player_id } of due) {
    for (const { endpoint } of endpoints.all(player_id) as { endpoint: string }[]) {
      const status = await send(endpoint, ttl).catch(() => 0);
      if (status === 404 || status === 410) {
        db().prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
        gone++;
      } else if (status >= 200 && status < 300) sent++;
    }
  }
  return `${sent} delivered to push services${gone ? `, ${gone} lapsed browsers removed` : ""}`;
}
