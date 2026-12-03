import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { getLeague } from "@/lib/leagues";
import { ensureRound, getRound, openRoundId } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";
import { latestRound, leagueDetail } from "@/lib/views";

/** A league's table and fixtures. `?round=3` picks a round; without it, the latest one with scores. */
export const GET = route(async (request: Request, { params }: { params: Promise<{ code: string }> }) => {
  const league = getLeague((await params).code);
  if (!league) throw new UserError("No league has that code.", 404);
  const wanted = new URL(request.url).searchParams.get("round");
  const round = wanted ? getRound(Number(wanted)) : latestRound(ensureRound(openRoundId()));
  if (!round) throw new UserError("There is no such round.", 404);
  return Response.json(leagueDetail(league, round, (await currentPlayer())?.id));
});
