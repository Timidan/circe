import { hasKey } from "@/lib/coingecko";
import { db, now } from "@/lib/db";
import { route } from "@/lib/http";

/** For the deploy and the scheduler: is the database answering, and when did the lists last refresh? */
export const GET = route(async () => {
  const round = db().prepare("SELECT id, status, lists_built_at FROM rounds ORDER BY id DESC LIMIT 1").get() as { id: number; status: string; lists_built_at: number | null } | undefined;
  return Response.json({ ok: true, now: now(), coingecko_key: hasKey, sealing: Boolean(process.env.SOLANA_SEAL_KEY), latest_round: round ?? null });
});
