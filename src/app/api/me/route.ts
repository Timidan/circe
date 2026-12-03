import { route } from "@/lib/http";
import { leaguesOf } from "@/lib/leagues";
import { chipsLeft, openRoundId, streak } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";

/** Who this device is signed in as, with their streak, chips and leagues. `player` is null for a visitor. */
export const GET = route(async () => {
  const player = await currentPlayer();
  if (!player) return Response.json({ player: null });
  return Response.json({
    player,
    streak: streak(player.id),
    chips: chipsLeft(player.id, openRoundId()),
    leagues: leaguesOf(player.id).map((l) => ({ code: l.code, name: l.name, rules: l.rules })),
  });
});
