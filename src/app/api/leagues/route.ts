import { body, limit, route } from "@/lib/http";
import { createLeague } from "@/lib/leagues";
import { parseRules } from "@/lib/scoring";
import { refreshSeeker } from "@/lib/seeker";
import { requirePlayer } from "@/lib/session";

/** Start a league: a name and, optionally, rules. Anything left out takes the default. */
export const POST = route(async (request: Request) => {
  const player = await requirePlayer();
  limit(`league:${player.id}`, 10, 3600);
  const data = await body(request);
  if (parseRules(data.rules).seeker) await refreshSeeker(player.id);
  const league = createLeague(player.id, data.name, data.rules);
  return Response.json({ code: league.code, name: league.name, rules: league.rules, start_round: league.start_round }, { status: 201 });
});
