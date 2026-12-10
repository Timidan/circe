import { clientOf, limit, route } from "@/lib/http";
import { signInInput } from "@/lib/wallet";

/**
 * Step one of signing in with a wallet on one trip (Sign In With Solana): the fields the wallet writes its message
 * from, with a nonce kept for ten minutes. The same thing the website asks for when its wallet sheet opens.
 */
export const POST = route(async (request: Request) => {
  limit(`signin:${clientOf(request.headers)}`, 30, 600);
  return Response.json(signInInput(request.headers.get("host") ?? "circe"));
});
