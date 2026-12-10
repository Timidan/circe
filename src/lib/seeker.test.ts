// The Seeker Genesis Token check on real bytes: a Genesis Token mint copied from mainnet (9gyKni54…LwYZU) passes,
// and a plain mint with no extensions does not. No network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isGenesisMint } from "./seeker.ts";

const SGT_MINT = "AQAAAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9AQAAAAAAAAAAAQEAAADliqoXQL8nYdi6Lh6tJSsI62jSZGtIZojRoIG0IUwpvQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARIAQADliqoXQL8nYdi6Lh6tJSsI62jSZGtIZojRoIG0IUwpveWJkm0XmBofiHcH5IkGhI6YGUP+gVGTmnUrqnPiEJ7pDAAgAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9AwAgAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9FgBAAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9gRrVJ8M6QZMnayMydu3xyV8gns9mUOOXkgAGEcUnE3cXAEgAgRrVJ8M6QZMnayMydu3xyV8gns9mUOOXkgAGEcUnE3fliZJtF5gaH4h3B+SJBoSOmBlD/oFRk5p1K6pz4hCe6ajcAQAAAAAA";

test("isGenesisMint knows a Seeker Genesis Token mint", () => {
  const mint = Buffer.from(SGT_MINT, "base64");
  assert.equal(isGenesisMint(mint), true);
  assert.equal(isGenesisMint(Buffer.alloc(82)), false, "a plain mint with no extensions");
});
