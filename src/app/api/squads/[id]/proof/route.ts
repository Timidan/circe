import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { proofFor } from "@/lib/seal";

/** Everything needed to check one squad against the round's published fingerprint. Available once the round has locked. */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const proof = proofFor((await params).id);
  if (!proof) throw new UserError("That squad is not open yet, or does not exist.", 404);
  return Response.json(proof);
});
