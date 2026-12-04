import { body, clientOf, limit, route } from "@/lib/http";
import { claimTransfer } from "@/lib/session";

/** Spend a transfer code on this device. */
export const POST = route(async (request: Request) => {
  limit(`claim:${clientOf(request.headers)}`, 10, 3600);
  return Response.json({ player: await claimTransfer((await body(request)).code) });
});
