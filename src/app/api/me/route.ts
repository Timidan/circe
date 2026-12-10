import { route } from "@/lib/http";
import { leaguesOf } from "@/lib/leagues";
import { chipsLeft, openRoundId, streak } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";
import { trophiesOf } from "@/lib/trophies";
import { seasonSoFar } from "@/lib/views";

/** Who this device is signed in as, with their streak, chips, leagues, trophies and season so far. `player` is null for a visitor. */
export const GET = route(async () => {
  const player = await currentPlayer();
  if (!player) return Response.json({ player: null });
  return Response.json({
    player,
    streak: streak(player.id),
    chips: chipsLeft(player.id, openRoundId()),
    leagues: leaguesOf(player.id).map((l) => ({ code: l.code, name: l.name, rules: l.rules })),
    // `league` is null for a win across all of circe.
    trophies: trophiesOf(player.id).map((t) => ({ round: t.round_id, league: t.league, league_id: t.league_id, kind: t.kind, points: t.points, mint: t.mint })),
    // Null before the first deadline.
    season: await seasonSoFar(player.id),
  });
});
