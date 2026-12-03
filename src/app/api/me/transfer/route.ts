import { limit, route } from "@/lib/http";
import { requirePlayer, transferCode } from "@/lib/session";

/** Make a one-use code, good for 15 minutes, to sign in as this player on another device. */
export const POST = route(async () => {
  const player = await requirePlayer();
  limit(`transfer:${player.id}`, 5, 3600);
  return Response.json(transferCode(player.id));
});
