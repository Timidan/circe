import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { getRound } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";
import { roundDetail } from "@/lib/views";

/** One round's table. Picks, places, what each pick scored and the seal appear only after its deadline; `you` marks the caller's own row. */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const round = getRound(Number((await params).id));
  if (!round) throw new UserError("There is no such round.", 404);
  return Response.json(await roundDetail(round, (await currentPlayer())?.id));
});
