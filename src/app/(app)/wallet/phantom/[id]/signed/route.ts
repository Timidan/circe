import { redirect } from "next/navigation";
import { UserError } from "@/lib/db";
import { clientOf, limit } from "@/lib/http";
import { failOf, phantomSigned, replyFail } from "@/lib/phantom";
import { currentPlayer, linkWallet, signInWithWallet } from "@/lib/session";

/** Phantom comes back here with the signature. A good one links the wallet or signs this browser in, then goes on. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reply = Object.fromEntries(new URL(request.url).searchParams);
  // Phantom's own error code rides along (digits only), so a failure on someone's phone can be told apart.
  const code = /^-?\d{1,6}$/.test(reply.errorCode ?? "") ? `&code=${reply.errorCode}` : "";
  const page = (fail: string) => `/wallet/phantom/${encodeURIComponent(id)}?fail=${fail}${code}`;
  let to = page(replyFail(reply.errorCode ?? ""));
  if (!reply.errorCode) {
    try {
      limit(`phantom:${clientOf(request.headers)}`, 30, 600);
      const { address, starter, back } = phantomSigned(id, reply);
      const player = await currentPlayer();
      // This browser must be signed in as whoever started, or signed out if they were. So a sign-in link sent to someone
      // else never links a wallet to their player, nor swaps the player they are signed in as.
      if ((player?.id ?? null) !== starter) throw new UserError("Started in another browser.", 403);
      if (player) linkWallet(player.id, address);
      else await signInWithWallet(address);
      to = back;
    } catch (e) {
      to = page(failOf(e));
    }
  }
  redirect(to);
}
