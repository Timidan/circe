import { seasonOf } from "@/lib/config";
import { ATTRIBUTION } from "@/lib/coingecko";
import { now } from "@/lib/db";
import { route } from "@/lib/http";
import { chipsLeft, dayMoves, ensureRound, openRoundId, roundAssets, squadOf, streak } from "@/lib/rounds";
import { SLOTS } from "@/lib/scoring";
import { currentPlayer } from "@/lib/session";
import { SLOT_INFO, ruleOf } from "@/lib/slots";
import { ownSquad, roundView, thin } from "@/lib/views";

/** The round that is open for picks: its deadline, its five lists and, for a signed-in player, their squad, chips and streak. */
export const GET = route(async () => {
  const player = await currentPlayer();
  const round = ensureRound(openRoundId());
  const assets = roundAssets(round.id);
  const squad = player ? squadOf(round.id, player.id) : undefined;
  const day = dayMoves(round.id);
  return Response.json({
    now: now(),
    round: { ...roundView(round), season: seasonOf(round.id), lists_ready: assets.length > 0 },
    lists: SLOTS.map((slot) => ({
      slot, title: SLOT_INFO[slot].title, rule: ruleOf(slot, assets),
      assets: assets.filter((a) => a.slot === slot).map((a) => ({
        key: a.key, name: a.name, symbol: a.symbol, image: a.image, note: a.note, price: a.price_now ?? a.price_listed, change_7d: a.change_7d,
        change_24h: day[a.key] != null ? day[a.key] * 100 : null, // percent, as change_7d
        // Coingecko's 7-day sparkline, thinned: enough to draw a row's small chart without a call per row.
        spark: a.spark ? thin(JSON.parse(a.spark) as number[], 42) : null,
      })),
    })),
    me: player ? { player, squad: squad ? ownSquad(squad) : null, chips: chipsLeft(player.id, round.id), streak: streak(player.id) } : null,
    attribution: ATTRIBUTION,
  });
});
