// Fills a development database with three weeks of play, so every screen can be seen before a real deadline passes:
// week 1 final, week 2 live, week 3 open. Lists are real (copied from data/rehearsal.db, or built from Coingecko);
// price moves, sparklines and price paths are made up. Never point it at the production database.
//
//   node scripts/seed-dev.ts            then restart the "longball" dev server, which reads data/dev.db
//
// With SEAL_KEY_FILE and SOLANA_RPC_URL set (a funded key and a local validator), the weeks are sealed for real.
// It writes the first deadline the server must use to data/dev-first-deadline.txt, and the cookie for "Temi".
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const FILE = "data/dev.db";
const WEEK = 604_800;
const DAY = 86_400;
const real = Math.floor(Date.now() / 1000);
// Week 2 locked three days ago; week 3 closes in four.
const FIRST = real - WEEK - 3 * DAY;

for (const f of [FILE, `${FILE}-wal`, `${FILE}-shm`]) rmSync(f, { force: true });
process.env.DATABASE_FILE = FILE;
process.env.LONGBALL_FIRST_DEADLINE = String(FIRST);
if (process.env.SEAL_KEY_FILE) process.env.SOLANA_SEAL_KEY = readFileSync(process.env.SEAL_KEY_FILE, "utf8").trim();
else delete process.env.SOLANA_SEAL_KEY;

const { db, setClock } = await import("../src/lib/db.ts");
const { tick } = await import("../src/lib/engine.ts");
const { createLeague, joinLeague } = await import("../src/lib/leagues.ts");
const { POINT_SECONDS, getRound, roundAssets, saveSquad } = await import("../src/lib/rounds.ts");
const { SLOTS } = await import("../src/lib/scoring.ts");
const { buildLists } = await import("../src/lib/slots.ts");
type Asset = Awaited<ReturnType<typeof buildLists>>[number];

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const swing: Record<string, number> = { blue: 0.08, sol: 0.15, new: 0.4, stock: 0.06, gold: 0.03 };

// A made-up seven-day line that ends at today's price and starts where the seven-day change says it started.
function sparkFor(a: Asset): number[] | null {
  if (!a.price) return null;
  const start = a.price / (1 + (a.change7d ?? 0) / 100);
  const n = 42;
  const out: number[] = [];
  let noise = 0;
  for (let i = 0; i < n; i++) {
    noise = noise * 0.7 + (rand() - 0.5) * swing[a.slot] * 0.4;
    out.push((start + ((a.price - start) * i) / (n - 1)) * (1 + (i === n - 1 ? 0 : noise)));
  }
  return out;
}

// The lists: the newest round in the rehearsal database, or a fresh build.
let lists: Asset[];
if (existsSync("data/rehearsal.db")) {
  const r = new DatabaseSync("data/rehearsal.db", { readOnly: true });
  const id = (r.prepare("SELECT MAX(round_id) AS id FROM round_assets").get() as { id: number }).id;
  lists = (r.prepare("SELECT * FROM round_assets WHERE round_id = ? ORDER BY rowid").all(id) as Record<string, never>[]).map((a) => ({
    slot: a.slot, key: a.key, kind: a.kind, ref: a.ref, name: a.name, symbol: a.symbol, image: a.image, note: a.note, source: a.source,
    price: a.price_listed, change7d: a.change_7d,
  }));
  for (const a of lists) a.spark = sparkFor(a);
} else {
  lists = await buildLists();
}

const price = Object.fromEntries(lists.map((a) => [a.key, a.price ?? 1]));
const move = (scale = 1) => {
  for (const a of lists) price[a.key] *= 1 + (rand() * 2 - 1) * swing[a.slot] * scale;
};
const source = {
  lists: async () => lists,
  prices: async (assets: { key: string }[]) => Object.fromEntries(assets.map((a) => [a.key, price[a.key]])),
};

let clock = FIRST - DAY;
setClock(() => clock);
const step = async () => console.log((await tick({ source })).join("; ") || "(nothing)");

// Players. Temi is the one you sign in as.
const names = ["Temi", "Ada", "Bisi", "Chidi", "Dayo", "Emeka", "Funke", "Gbenga", "Halima"];
const ids: Record<string, string> = {};
let temiToken = "";
for (const n of names) {
  const token = randomBytes(24).toString("base64url");
  ids[n] = randomBytes(8).toString("hex");
  db().prepare("INSERT INTO players (id, nickname, token_hash, created_at) VALUES (?, ?, ?, ?)")
    .run(ids[n], n, createHash("sha256").update(token).digest("hex"), clock);
  if (n === "Temi") temiToken = token;
}

const pick = (who: string, extras: Record<string, unknown> = {}) => {
  const inPlay = SLOTS.filter((s) => lists.some((a) => a.slot === s));
  const picks = Object.fromEntries(inPlay.map((s) => {
    const of = lists.filter((a) => a.slot === s);
    return [s, of[Math.floor(rand() * of.length)].key];
  }));
  const captain = inPlay[Math.floor(rand() * inPlay.length)];
  const vice = inPlay.find((s) => s !== captain);
  saveSquad(ids[who], picks, captain, { vice, guess: Math.round((rand() * 10 - 5) * 10) / 10, ...extras });
};

// Week 1: everyone enters, leagues are made.
await step();
for (const n of names) pick(n, n === "Temi" ? { chip: "triple" } : n === "Bisi" ? { chip: "shield" } : {});
const yaba = createLeague(ids.Temi, "Yaba boys", {});
const office = createLeague(ids.Ada, "Office league", { format: "h2h" });
const last = createLeague(ids.Chidi, "Last one standing", { format: "survivor", lives: 2 });
for (const n of names.slice(1)) joinLeague(yaba.code, ids[n]);
for (const n of ["Temi", "Bisi", "Dayo", "Emeka", "Funke"]) joinLeague(office.code, ids[n]);
for (const n of ["Temi", "Ada", "Dayo", "Gbenga", "Halima"]) joinLeague(last.code, ids[n]);

clock = FIRST + 5;
await step(); // lock week 1
move();
clock = FIRST + 3 * DAY;
await step();

// Week 2: seven enter again, two are carried over.
for (const n of names.slice(0, 7)) pick(n);
move();
clock = FIRST + WEEK + 5;
await step(); // settle week 1, lock week 2

// Week 3 so far: three days of moves, four squads in.
move(0.6);
clock = real;
await step();
for (const n of ["Temi", "Ada", "Chidi", "Funke"]) pick(n);
setClock(null);

// A price path for each week, every quarter hour from the lock to the end (or to now): a wander between the stored ends.
const insert = db().prepare("INSERT OR REPLACE INTO price_points (round_id, key, t, price) VALUES (?, ?, ?, ?)");
db().exec("BEGIN");
for (const id of [1, 2]) {
  const round = getRound(id)!;
  const end = Math.min(round.ends_at, real);
  for (const a of roundAssets(id)) {
    const from = a.price_lock;
    const to = round.status === "final" ? a.price_final : a.price_now;
    if (!from || !to) continue;
    const steps = Math.floor((end - round.starts_at) / POINT_SECONDS);
    let wander = 0;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      wander = wander * 0.96 + (rand() - 0.5) * swing[a.slot] * 0.08;
      const bridge = wander * Math.sin(Math.PI * f); // pinned at both ends
      insert.run(id, a.key, round.starts_at - (round.starts_at % POINT_SECONDS) + i * POINT_SECONDS, (from + (to - from) * f) * (1 + bridge));
    }
  }
}

db().exec("COMMIT");

writeFileSync("data/dev-cookie.txt", temiToken);
writeFileSync("data/dev-first-deadline.txt", String(FIRST));
console.log(`\nSeeded ${FILE}. First deadline ${FIRST}, written to data/dev-first-deadline.txt.`);
console.log(`Leagues: ${yaba.code} classic, ${office.code} head to head, ${last.code} survivor. Temi's cookie is in data/dev-cookie.txt.`);
