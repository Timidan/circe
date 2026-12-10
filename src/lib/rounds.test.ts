// The 24-hour move behind "Today": the price a day ago against the latest one, and nothing without a day of prices.
process.env.DATABASE_FILE = ":memory:";
process.env.LONGBALL_FIRST_DEADLINE = "2000000000";

import assert from "node:assert/strict";
import { test } from "node:test";

const { setClock } = await import("./db.ts");
const { dayMoves, ensureRound, savePrices, saveLists } = await import("./rounds.ts");

test("dayMoves compares a day ago with now, and waits for a day of prices", () => {
  let clock = 1_999_000_000;
  setClock(() => clock);
  const round = ensureRound(1);
  const asset = (key: string) => ({ slot: "blue" as const, key, kind: "coin" as const, ref: key, name: key, symbol: key, image: null, note: null, source: "test", price: 100, change7d: 0 });
  saveLists(round.id, [asset("btc"), asset("eth")]);
  savePrices(round.id, { btc: 100 });
  clock += 86_400;
  savePrices(round.id, { btc: 110, eth: 50 });
  const moves = dayMoves(round.id);
  assert.equal(Math.round(moves.btc * 1000) / 1000, 0.1);
  assert.equal(moves.eth, undefined, "eth has no price from a day ago");
});
