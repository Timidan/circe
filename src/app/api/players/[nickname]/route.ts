import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { recordOf } from "@/lib/views";

/** A player's public record: their locked weeks, each with its Solana seals, and their trophies. */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ nickname: string }> }) => {
  const record = await recordOf(decodeURIComponent((await params).nickname));
  if (!record) throw new UserError("There is no player by that name.", 404);
  return Response.json(record);
});
