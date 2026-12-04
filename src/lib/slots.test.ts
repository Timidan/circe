// The list rules that keep a slot fair: no geared funds or repeats in Gold or fund, no risky tokens in New on Solana.
import assert from "node:assert/strict";
import { test } from "node:test";
import { looksSafe, pickFunds, safetyFacts } from "./slots.ts";

test("funds leave out geared funds, bond and cash funds, and repeats of gold, silver and the S&P 500", () => {
  // Coingecko's tokenized funds on 2 Dec 2026, largest first.
  const funds = ["SPDR S&P 500 ETF Trust", "Invesco QQQ ETF", "Direxion Daily Semi Bull 3X ETF", "iShares Core S&P 500 ETF",
    "ProShares UltraPro QQQ", "SPDR Gold Shares", "iShares 0-3 Month Treasury Bond ETF", "Tradr 2X Long SNDK Daily ETF", "Roundhill Memory ETF"].map((name) => ({ name }));
  const picked = pickFunds([{ name: "Gold" }, { name: "Silver" }], funds, 3).map((f) => f.name);
  // The treasury fund is left out too: it barely moves, so it would sit mid-list every week.
  assert.deepEqual(picked, ["SPDR S&P 500 ETF Trust", "Invesco QQQ ETF", "Roundhill Memory ETF"]);
});

test("a token with a live mint authority or concentrated holders is left out", () => {
  const sound = { mint_authority: null, freeze_authority: "no", holders: { count: 50_594, distribution_percentage: { top_10: "18.8" } } };
  assert.equal(looksSafe(sound), true);
  assert.equal(looksSafe({ ...sound, mint_authority: "yes" }), false);
  assert.equal(looksSafe({ ...sound, holders: { count: 50_594, distribution_percentage: { top_10: "63.6" } } }), false);
  // The picker claims nothing about authorities Coingecko has not checked.
  assert.equal(safetyFacts(sound), "50,594 holders, top 10 hold 19%");
  assert.equal(safetyFacts({ ...sound, mint_authority: "no" }), "50,594 holders, top 10 hold 19%, nobody can mint more or freeze wallets");
});
