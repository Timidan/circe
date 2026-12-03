import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { getRound } from "@/lib/rounds";
import { roundDetail } from "@/lib/views";

/** One round's table. Picks, places and the seal appear only after its deadline. */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const round = getRound(Number((await params).id));
  if (!round) throw new UserError("There is no such round.", 404);
  return Response.json(await roundDetail(round));
});
