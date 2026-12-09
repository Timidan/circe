import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { getRound, table } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";
import { raceOf } from "@/lib/views";

/**
 * A round as a race: every squad's points through the week, each line ending on its score in the table. `x` runs from
 * the deadline (0) to the end of the round (1). `me` marks the caller's own squad. 404 before the deadline: until
 * then nobody's picks may leave the server.
 */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const round = getRound(Number((await params).id));
  if (!round || round.status === "open") throw new UserError("That round has no race yet.", 404);
  const { list } = await table(round);
  const player = await currentPlayer();
  const mine = player ? list.find((s) => s.player_id === player.id)?.id : undefined;
  // Names stay names here: a client writes "You" for the runner marked `me`.
  const { x, runners } = raceOf(round, list, mine);
  return Response.json({ x, runners: runners.map((r) => ({ ...r, name: list.find((s) => s.id === r.id)?.nickname ?? r.name })) });
});
