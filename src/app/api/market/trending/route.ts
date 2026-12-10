import { route } from "@/lib/http";
import { trending } from "@/lib/market";
import { openRoundId, roundAssets } from "@/lib/rounds";

/**
 * Which assets in the week taking picks and the week being played are trending on Coingecko right now, and where:
 * `coingecko` (Coingecko's search trending) or `solana` (Solana's trending pools). Cached for 15 minutes.
 */
export const GET = route(async () => {
  const open = openRoundId();
  const keys = new Set([...roundAssets(open), ...roundAssets(open - 1)].map((a) => a.key));
  const now = await trending();
  return Response.json({ trending: Object.fromEntries([...now].filter(([id]) => keys.has(id))) });
});
