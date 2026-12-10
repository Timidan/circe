import { body, limit, route } from "@/lib/http";
import { mintTrophy } from "@/lib/mint";
import { requirePlayer } from "@/lib/session";

/** Mint one of the caller's trophies to their linked wallet on Solana. Body: { round, league, kind }; league "" is all of circe. */
export const POST = route(async (request: Request) => {
  const player = await requirePlayer();
  limit(`mint:${player.id}`, 10, 3600);
  const data = await body(request);
  return Response.json(await mintTrophy(player.id, Number(data.round), String(data.league ?? ""), String(data.kind)));
});
