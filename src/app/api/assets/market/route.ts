import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { assetMarket } from "@/lib/market";
import { getRound, roundAssets } from "@/lib/rounds";

/**
 * One asset's market from Coingecko, for its panel: 30 days of prices, size, the day's trading, distance from its high
 * and, for a Solana token, its deepest pool's last 24 hours. `?round=1&key=bitcoin`. Only assets in a week's lists.
 */
export const GET = route(async (request: Request) => {
  const q = new URL(request.url).searchParams;
  const round = getRound(Number(q.get("round")));
  const a = round ? roundAssets(round.id).find((x) => x.key === q.get("key")) : undefined;
  if (!a) throw new UserError("That asset is not in this week's lists.", 404);
  return Response.json(await assetMarket(a));
});
