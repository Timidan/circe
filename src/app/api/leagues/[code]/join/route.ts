import { limit, route } from "@/lib/http";
import { joinLeague } from "@/lib/leagues";
import { requirePlayer } from "@/lib/session";

/** Join a league by its code. Joining twice changes nothing. */
export const POST = route(async (_request: Request, { params }: { params: Promise<{ code: string }> }) => {
  const player = await requirePlayer();
  limit(`join:${player.id}`, 30, 3600);
  const league = joinLeague((await params).code, player.id);
  return Response.json({ code: league.code, name: league.name, rules: league.rules });
});
