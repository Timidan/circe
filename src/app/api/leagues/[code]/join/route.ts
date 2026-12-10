import { limit, route } from "@/lib/http";
import { getLeague, joinLeague } from "@/lib/leagues";
import { refreshSeeker } from "@/lib/seeker";
import { requirePlayer } from "@/lib/session";

/** Join a league by its code. Joining twice changes nothing. */
export const POST = route(async (_request: Request, { params }: { params: Promise<{ code: string }> }) => {
  const player = await requirePlayer();
  limit(`join:${player.id}`, 30, 3600);
  const code = (await params).code;
  if (getLeague(code)?.rules.seeker) await refreshSeeker(player.id);
  const league = joinLeague(code, player.id);
  return Response.json({ code: league.code, name: league.name, rules: league.rules });
});
