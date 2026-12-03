import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_RULES, change, fixtures, matchPoints, median, parseRules, slotPoints, squadScore, survives, type Entry, type Slot } from "./scoring.ts";

const lists: Record<Slot, Record<string, number | null>> = {
  blue: { btc: 0.02, eth: -0.01, sol: 0.05 },
  sol: { jup: 0.1, ray: 0.1, wif: -0.2 },
  new: { rocket: 40, flat: 0, rug: -0.9 },
  stock: { tsla: 0.1, nvda: 0.02, ghost: null },
  gold: { gold: 0.03, silver: 0.01, oil: -0.02 },
};
// The squad rules below are checked against a fixed points table, so they test the rules, not the spread of points.
const points: Record<Slot, Record<string, number>> = {
  blue: { sol: 10, btc: 5.5, eth: 1 },
  sol: { jup: 7.8, ray: 7.8, wif: 1 },
  new: { rocket: 10, flat: 5.5, rug: 1 },
  stock: { tsla: 10, nvda: 1 },
  gold: { gold: 10, silver: 5.5, oil: 1 },
};
const squad: Entry = { picks: { blue: "sol", sol: "jup", new: "rocket", stock: "tsla", gold: "oil" }, captain: "stock", vice: "blue" };

test("a 4000% week earns the same as any other first place, ties share places, missing prices are left out", () => {
  const ten = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i}`, 0.1 - i * 0.01]));
  assert.deepEqual(Object.values(slotPoints(ten)), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(Object.values(slotPoints(lists.new)), Object.values(slotPoints({ a: 0.01, b: 0, c: -0.01 })));
  assert.deepEqual(slotPoints(lists.sol), { jup: 6, ray: 6, wif: 4.5 });
  assert.deepEqual(slotPoints(lists.stock), { tsla: 6, nvda: 5 });
  assert.equal(change(0, 5), null);
  assert.equal(change(2, 0), -1);
});

test("a small list pays a narrower range, one point a place, so a thin list cannot decide the week", () => {
  // Three coins pay 6.5, 5.5, 4.5; five pay 7.5 down to 3.5. The middle stays 5.5 whatever the size.
  assert.deepEqual(slotPoints(lists.gold), { gold: 6.5, silver: 5.5, oil: 4.5 });
  const five = slotPoints({ a: 5, b: 4, c: 3, d: 2, e: 1 });
  assert.deepEqual(Object.values(five), [7.5, 6.5, 5.5, 4.5, 3.5]);
});

test("default rules: captain doubles, the triple chip trebles", () => {
  // sol 10 + jup 7.8 + rocket 10 + tsla 10 x2 + oil 1
  assert.equal(squadScore(squad, points).total, 48.8);
  assert.equal(squadScore({ ...squad, chip: "triple" }, points).total, 58.8);
  assert.equal(squadScore({ ...squad, chip: "triple" }, points, { ...DEFAULT_RULES, chips: false }).total, 48.8);
  // The shield lifts the worst pick, oil at 1, to the halfway mark of 5.5.
  assert.equal(squadScore({ ...squad, chip: "shield" }, points).total, 53.3);
});

test("a void captain passes the armband to the vice-captain and earns the halfway mark", () => {
  const s = squadScore({ ...squad, picks: { ...squad.picks, stock: "ghost" } }, points);
  assert.equal(s.captain, "blue");
  assert.equal(s.parts.stock.void, true);
  // sol 10 x2 + jup 7.8 + rocket 10 + ghost 5.5 + oil 1
  assert.equal(s.total, 44.3);
  assert.equal(squadScore({ ...squad, picks: { ...squad.picks, stock: "ghost" } }, points, { ...DEFAULT_RULES, vice: "off" }).total, 39.8);
});

test("confidence, half vice-captain, no captain and the differential bonus", () => {
  const ranked = squadScore({ ...squad, ranking: ["new", "stock", "blue", "sol", "gold"] }, points, { ...DEFAULT_RULES, captain: "confidence" });
  assert.equal(ranked.total, 10 * 5 + 10 * 4 + 10 * 3 + 7.8 * 2 + 1);
  assert.equal(squadScore(squad, points, { ...DEFAULT_RULES, vice: "half" }).total, 53.8);
  assert.equal(squadScore(squad, points, { ...DEFAULT_RULES, captain: "none" }).total, 38.8);
  const share = { blue: { sol: 0.5 }, sol: { jup: 0.05 }, new: { rocket: 0.05 }, stock: { tsla: 0.2 }, gold: { oil: 0.01 } } as Record<Slot, Record<string, number>>;
  // rocket is rare and scored 10: +2. jup is rare but scored 7.8, oil is rare but scored 1: no bonus.
  assert.equal(squadScore(squad, points, { ...DEFAULT_RULES, differential: true }, share).total, 50.8);
});

test("rules from untrusted input fall back to defaults", () => {
  assert.deepEqual(parseRules({ format: "h2h", captain: "sextuple", extra: 1 }), { ...DEFAULT_RULES, format: "h2h" });
  assert.deepEqual(parseRules("nonsense"), DEFAULT_RULES);
});

test("round-robin: everyone meets everyone once, an odd league gets one bye a round", () => {
  const five = ["a", "b", "c", "d", "e"];
  const met = new Set<string>();
  for (let turn = 0; turn < 5; turn++) {
    const round = fixtures(five, turn);
    assert.equal(round.filter(([, away]) => away == null).length, 1);
    assert.equal(new Set(round.flat().filter(Boolean)).size, 5);
    for (const [home, away] of round) if (away) met.add([home, away].sort().join("-"));
  }
  assert.equal(met.size, 10);
  assert.deepEqual(fixtures(["a"], 0), []);
  assert.equal(matchPoints(40, 39.9), 3);
  assert.equal(matchPoints(40, 40), 1);
  assert.equal(median([10, 30, 20]), 20);
  assert.equal(median([10, 20, 30, 45]), 25);
});

test("survivor: the captain must finish in the top half", () => {
  assert.equal(survives(squad, points), true);
  assert.equal(survives({ ...squad, captain: "gold" }, points), false);
  assert.equal(survives({ ...squad, picks: { ...squad.picks, stock: "ghost" } }, points), true);
});
