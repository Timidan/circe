import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clientOf, limit } from "@/lib/http";
import { PHANTOM_COOKIE, failOf, phantomSigned, phantomTake, replyFail } from "@/lib/phantom";
import { settleWallet } from "@/lib/session";

/**
 * Phantom comes back here with the signature, in the phone's default browser. If that is the browser that started,
 * the wallet is linked or this browser signed in. If not, the proof waits for the player to go back to the one that
 * started (`phantomClaim`), so a sign-in link opened anywhere else changes nothing there.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reply = Object.fromEntries(new URL(request.url).searchParams);
  // Phantom's own error code rides along (digits only), so a failure on someone's phone can be told apart.
  const code = /^-?\d{1,6}$/.test(reply.errorCode ?? "") ? `&code=${reply.errorCode}` : "";
  const page = (query: string) => `/wallet/phantom/${encodeURIComponent(id)}?${query}`;
  let to = page(`fail=${replyFail(reply.errorCode ?? "")}${code}`);
  if (!reply.errorCode) {
    try {
      limit(`phantom:${clientOf(request.headers)}`, 30, 600);
      phantomSigned(id, reply);
      const jar = await cookies();
      const taken = jar.get(PHANTOM_COOKIE)?.value === id ? phantomTake(id) : null;
      if (!taken) to = page("ok=elsewhere");
      else {
        jar.delete(PHANTOM_COOKIE);
        // A wallet no player owns yet is held for the squad this browser is about to save.
        to = (await settleWallet(taken.address)).done === "ready" ? "/pick" : taken.back;
      }
    } catch (e) {
      to = page(`fail=${failOf(e)}`);
    }
  }
  redirect(to);
}
