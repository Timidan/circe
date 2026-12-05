import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Panel, button } from "@/components/ui";
import { clientOf, limit } from "@/lib/http";
import { PHANTOM_FAILS, failOf, originOf, phantomConnected, replyFail } from "@/lib/phantom";
import { short } from "@/lib/time";

/**
 * Phantom comes back here after connecting. Opening Phantom again needs a tap, so this page shows the link that asks
 * Phantom to sign. A sign-in that stopped also ends here, with what went wrong.
 */
export default async function PhantomReturn({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await connection();
  const { id } = await params;
  const reply = await searchParams;
  // Phantom finished in a browser other than the one that started: the player finishes back there.
  if (reply.ok === "elsewhere")
    return (
      <main className="mx-auto max-w-md">
        <Panel>
          <h1 className="text-[20px] font-bold">Signed in Phantom</h1>
          <p className="mt-2 text-[15px]">Go back to the browser you started in to finish.</p>
        </Panel>
      </main>
    );
  let fail = reply.fail ?? (reply.errorCode ? replyFail(reply.errorCode) : null);
  let next: { address: string; url: string } | null = null;
  if (!fail) {
    try {
      const h = await headers();
      limit(`phantom:${clientOf(h)}`, 30, 600);
      const host = h.get("host") ?? "";
      next = phantomConnected(id, reply, originOf(host), host);
    } catch (e) {
      fail = failOf(e);
    }
  }
  return (
    <main className="mx-auto max-w-md">
      <Panel>
        {next ? (
          <>
            <h1 className="text-[20px] font-bold">Phantom connected</h1>
            <p className="mono mt-1 text-[15px] text-soft">{short(next.address, 6, 6)}</p>
            <a href={next.url} className={`mt-5 ${button.primary}`}>
              Sign the message in Phantom
            </a>
            <p className="mt-3 text-[14px] text-soft">Free. It sends no transaction.</p>
          </>
        ) : (
          <>
            <h1 className="text-[20px] font-bold">Phantom</h1>
            <p role="alert" className="mt-2 rounded-[12px] border border-down/40 bg-down/10 px-3 py-2 text-[15px] font-semibold text-down">
              {PHANTOM_FAILS[fail ?? "failed"] ?? PHANTOM_FAILS.failed}
            </p>
            {/^-?\d{1,6}$/.test(reply.errorCode ?? reply.code ?? "") && (
              <p className="mt-2 text-[13px] text-soft">Phantom&apos;s code: {reply.errorCode ?? reply.code}</p>
            )}
            <Link href={fail === "none" ? "/pick" : "/me"} className={`mt-4 ${button.primary}`}>
              {fail === "none" ? "Pick your five" : "Try again"}
            </Link>
          </>
        )}
      </Panel>
    </main>
  );
}
