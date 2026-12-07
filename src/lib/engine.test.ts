// One full pass through the game on a database in memory, with a fixed price table in place of Coingecko:
// lists, squads, a deadline, live scores, a result, three league formats, a carried squad and the seal.
process.env.DATABASE_FILE = ":memory:";
process.env.LONGBALL_FIRST_DEADLINE = "2000000000";
process.env.LONGBALL_ROUND_SECONDS = "604800";

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

const { db, setClock } = await import("./db.ts");
const { tick } = await import("./engine.ts");
const { createLeague, getLeague, joinLeague, leagueFixtures, leagueTable } = await import("./leagues.ts");
const { merkleRoot, verifyProof } = await import("./merkle.ts");
const { chipsLeft, getRound, race, roundAssets, saveSquad, squadOf, streak, table } = await import("./rounds.ts");
const { roundDetail } = await import("./views.ts");
const { proofFor } = await import("./seal.ts");
const { trophiesOf } = await import("./trophies.ts");
const { SLOTS } = await import("./scoring.ts");

const DEADLINE = 2_000_000_000;
const WEEK = 604_800;
let clock = DEADLINE - 7200;
setClock(() => clock);

const names = { blue: ["btc", "eth", "sol"], sol: ["jup", "ray", "wif"], new: ["aaa", "bbb", "ccc"], stock: ["tsla", "nvda", "aapl"], gold: ["gold", "silver", "spy"] };
const price: Record<string, number> = Object.fromEntries(Object.values(names).flat().map((k) => [k, 100]));
// Switches for what the price API can do wrong: leave a list out, answer with nothing, or stop reporting one asset.
const api = { newList: false, down: false, dropped: "" };
const source = {
  lists: async () =>
    SLOTS.filter((slot) => slot !== "new" || api.newList).flatMap((slot) =>
      names[slot].map((key) => ({ slot, key, kind: "coin" as const, ref: key, name: key, symbol: key, image: null, note: null, source: "test", price: price[key], change7d: 0 }))),
  prices: async (assets: { key: string }[]) => {
    if (api.down) return {}; // a 200 with nothing in it
    return Object.fromEntries(assets.filter((a) => a.key !== api.dropped).map((a) => [a.key, price[a.key]]));
  },
};
const player = (id: string) => db().prepare("INSERT INTO players (id, nickname, token_hash, created_at) VALUES (?, ?, ?, 0)").run(id, id, id);
const first = { blue: "btc", sol: "jup", new: "aaa", stock: "tsla", gold: "gold" };

test("a round from lists to result", async () => {
  // A list the API left out is asked for again on the next step, while nobody has entered yet.
  assert.match((await tick({ source }))[0], /built lists for round 1 \(12 assets\); EMPTY, will be asked for again: new/);
  api.newList = true;
  assert.deepEqual(await tick({ source }), [], "not before 15 minutes");
  clock += 901;
  assert.match((await tick({ source }))[0], /filled empty lists for round 1 \(15 assets\)$/);
  for (const id of ["ada", "bisi", "chidi"]) player(id);

  // What the server refuses.
  assert.throws(() => saveSquad("ada", { ...first, stock: "doge" }, "stock"), /Pick one from every list/);
  assert.throws(() => saveSquad("ada", first, "stock", { vice: "stock" }), /different pick/);
  assert.throws(() => saveSquad("ada", first, "stock", { ranking: ["blue", "blue", "sol", "new", "gold"] }), /Rank all five/);
  assert.throws(() => saveSquad("ada", first, "nobody"), /Choose a captain/);

  const ada = saveSquad("ada", first, "stock", { vice: "blue", chip: "triple" });
  saveSquad("bisi", { ...first, stock: "nvda", gold: "silver" }, "stock");
  assert.equal(proofFor(ada.id), null, "the salt stays private until the deadline");

  const classic = createLeague("ada", "Yaba boys", {});
  const h2h = createLeague("ada", "Head to head", { format: "h2h" });
  const survivor = createLeague("ada", "Last one standing", { format: "survivor", lives: 1 });
  for (const id of ["bisi", "chidi"]) for (const l of [classic, h2h]) joinLeague(l.code, id);
  joinLeague(survivor.code.toLowerCase(), "bisi");
  assert.throws(() => joinLeague("ZZZZZZ", "bisi"), /No league has that code/);

  // Once someone has entered, the lists are frozen: a rebuild adds nothing.
  names.blue.push("late");
  await tick({ source, rebuild: true });
  assert.equal(roundAssets(1).length, 15);
  names.blue.pop();

  // The deadline. With no prices the lock waits; it never falls back on old ones.
  api.dropped = "aapl"; // the API stops reporting one stock an hour before the deadline
  clock = DEADLINE + 5;
  api.down = true;
  assert.match((await tick({ source })).join("; "), /prices for round 1 NOT refreshed: fewer than half the coin prices came back/);
  assert.equal(getRound(1)!.status, "open");
  api.down = false;
  assert.match((await tick({ source })).join("; "), /locked round 1: 2 squads, 0 carried over/);
  assert.equal(roundAssets(1).find((a) => a.key === "aapl")!.price_lock, null, "a stale price is not a starting price: the asset is void");
  assert.deepEqual((await tick({ source })).filter((s) => /locked/.test(s)), [], "a second call does not lock again");
  assert.throws(() => saveSquad("chidi", first, "stock", { round: 1 }), /deadline for week 1 has passed/, "picks made for a closed week are refused");
  assert.equal(saveSquad("chidi", first, "stock", { chip: "triple" }).round_id, 2, "after a deadline, a new squad belongs to the next round");
  assert.throws(() => joinLeague(survivor.code, "chidi"), /already started/);
  assert.equal(leagueFixtures(getLeague(h2h.code)!, getRound(1)!).length, 2, "three players: one match and one bye");
  const proof = proofFor(ada.id)!;
  assert.ok(proof.matches && proof.root && verifyProof(proof.leaf, proof.path, proof.root));
  assert.equal(createHash("sha256").update(proof.sealed).digest("hex"), proof.leaf, "the published text hashes to the leaf");

  // During the week: tsla rises, nvda falls, silver beats gold. Lists that did not move tie at 5.5 each. aapl stays void.
  // Small lists pay a narrow range: stock (two priced) 6 and 5, gold (three) 6.5, 5.5 and 4.5.
  // ada: 5.5 x3 + tsla 6 x3 (triple chip) + gold 4.5 = 39. bisi: 5.5 x3 + nvda 5 x2 + silver 6.5 = 33.
  Object.assign(price, { tsla: 130, nvda: 80, aapl: 100, silver: 110, gold: 90, spy: 100 });
  await tick({ source });
  const live = await table(getRound(1)!);
  assert.deepEqual(live.list.map((s) => [s.player_id, s.total]), [["ada", 39], ["bisi", 33]]);
  // The race starts at the deadline with nothing moved: 5.5 a pick, so 33, or 38.5 with ada's Captain ×3.
  const run = race(getRound(1)!, live.list, live.list.map((s) => s.player_id));
  assert.deepEqual([run.x[0], run.lines.get("ada")![0], run.lines.get("bisi")![0]], [0, 38.5, 33]);

  // The end of the week.
  clock = DEADLINE + WEEK + 5;
  const done = (await tick({ source })).join("; ");
  assert.match(done, /settled round 1/);
  assert.match(done, /locked round 2: 3 squads, 2 carried over/);
  assert.equal(squadOf(1, "ada")!.points, 39);
  // The final standings are fingerprinted at the settle, with no key needed, and anyone can rebuild the root from
  // the public results alone: sha256("<hash>:<total to one decimal>") for each squad, as an outside checker would.
  const detail = await roundDetail(getRound(1)!);
  const leaves = detail.table.map((r) => createHash("sha256").update(`${r.hash}:${r.total!.toFixed(1)}`).digest("hex"));
  assert.ok(getRound(1)!.results_root);
  assert.equal(merkleRoot(leaves), getRound(1)!.results_root);
  assert.equal(detail.results_seal?.root, getRound(1)!.results_root);
  assert.equal(getRound(1)!.results_count, 2);

  const round = getRound(1)!;
  assert.deepEqual(leagueTable(getLeague(classic.code)!, round).map((r) => [r.player_id, r.season]), [["ada", 39], ["bisi", 33], ["chidi", 0]]);
  // Head to head with a median game: ada beats her opponent and the median (6), bisi sits on the median (1 or 4), chidi scores nothing.
  const matches = leagueTable(getLeague(h2h.code)!, round);
  assert.equal(matches.reduce((sum, r) => sum + r.played, 0), 3);
  assert.deepEqual([matches[0].player_id, matches[0].match_points], ["ada", 6]);
  assert.equal(matches.find((r) => r.player_id === "chidi")!.match_points, 0);
  const last = leagueTable(getLeague(survivor.code)!, round);
  // ada's captain tsla topped its list (6); bisi's captain nvda finished last (5), under the 5.5 pass mark.
  assert.deepEqual(last.map((r) => [r.player_id, r.alive, r.lives_left]), [["ada", true, 1], ["bisi", false, 0]]);

  // Trophies: ada topped both three-player leagues in week 1. The survivor league has two players and the week across
  // circe two squads, too few for either.
  assert.deepEqual(trophiesOf("ada").map((t) => [t.round_id, t.league, t.kind, t.points]), [[1, "Head to head", "week", 39], [1, "Yaba boys", "week", 39]]);
  assert.deepEqual(trophiesOf("bisi"), []);
  // A chip is spent for the season, but a league week won gives a Captain ×3 played before the win was known back, for
  // week 3 on (week 1 settled as week 2 locked): ada played it in week 1 and won that week. chidi played it in week 2,
  // which locked just before week 1's result; a week 1 league win would give it back too. An untouched squad is carried
  // once without its chip.
  assert.equal(chipsLeft("ada", 3).triple, 1);
  assert.equal(chipsLeft("chidi", 3).triple, 0);
  db().prepare("INSERT INTO trophies (player_id, round_id, league_id, kind, points, created_at) VALUES ('chidi', 1, 'x', 'week', 1, 0)").run();
  assert.equal(chipsLeft("chidi", 3).triple, 1);
  const carried = squadOf(2, "ada")!;
  assert.equal(carried.carried, 1);
  assert.equal(carried.chip, null);
  assert.equal(streak("ada"), 1, "one carried round is forgiven: it neither ends the streak nor adds to it");
  assert.equal(streak("chidi"), 1);
});
