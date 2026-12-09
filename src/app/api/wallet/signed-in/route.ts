import { body, clientOf, limit, route } from "@/lib/http";
import { settleWallet } from "@/lib/session";
import { proveSignIn } from "@/lib/wallet";

/**
 * Step two: the message the wallet signed and its signature, both base64. Checked against the nonce, the host and the
 * address; then the wallet is linked to the signed-in player (`linked`), this device is signed in as the player who
 * owns it (`signed-in`), or, when nobody owns it yet, it is held for the first squad this device saves (`ready`).
 */
export const POST = route(async (request: Request) => {
  limit(`signin:${clientOf(request.headers)}`, 30, 600);
  const data = await body(request);
  const bytes = (v: unknown) => Buffer.from(String(v ?? ""), "base64");
  return Response.json(await settleWallet(proveSignIn(data.address, bytes(data.signedMessage), bytes(data.signature))));
});
