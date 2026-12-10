import { route } from "@/lib/http";
import { currentPlayer } from "@/lib/session";
import { heldCoins } from "@/lib/wallet";

/**
 * The Coingecko ids of what the caller's own linked wallet holds on Solana, $1 or more of each, from Coingecko's wallet
 * balances. Empty with no linked wallet or when Coingecko does not answer in time. Never another player's.
 */
export const GET = route(async () => {
  const player = await currentPlayer();
  const held = player?.wallet ? await heldCoins(player.wallet) : null;
  return Response.json({ held: held ? [...held] : [] });
});
