import { hasKey } from "@/lib/coingecko";
import { db, now } from "@/lib/db";
import { route } from "@/lib/http";

// How late the engine may be before the site reports itself unwell: a scheduler that ticks every 5 minutes has
// missed three steps by then.
const LATE = 15 * 60;

/**
 * For a monitor and the deploy: is the database answering, and is the game moving? A 503 lists, in plain words, a
 * deadline that has not locked, a week that has not settled, a seal that has not gone out or prices that have gone stale.
 */
export const GET = route(async () => {
  const d = db();
  const t = now();
  const round = d.prepare("SELECT id, status, lists_built_at FROM rounds ORDER BY id DESC LIMIT 1").get() as { id: number; status: string; lists_built_at: number | null } | undefined;
  const pricesAt = (d.prepare("SELECT MAX(a.price_now_at) AS at FROM round_assets a JOIN rounds r ON r.id = a.round_id WHERE r.status != 'final'").get() as { at: number | null }).at;
  const since = t - LATE;
  const ids = (sql: string, ...args: number[]) => (d.prepare(sql).all(...args) as { id: number }[]).map((r) => r.id);
  const problems = [
    ...(pricesAt != null && t - pricesAt > LATE ? [`prices are ${Math.round((t - pricesAt) / 60)} minutes old`] : []),
    ...ids("SELECT id FROM rounds WHERE status = 'open' AND starts_at < ?", since).map((id) => `round ${id} is past its deadline and not locked`),
    ...ids("SELECT id FROM rounds WHERE status = 'live' AND ends_at < ?", since).map((id) => `round ${id} is over and not settled`),
    ...(process.env.SOLANA_SEAL_KEY
      ? ids("SELECT id FROM rounds WHERE (seal_root IS NOT NULL AND seal_tx IS NULL AND locked_at < ?) OR (results_root IS NOT NULL AND results_tx IS NULL AND settled_at < ?)", since, since).map((id) => `round ${id} is not sealed on Solana`)
      : []),
  ];
  return Response.json(
    { ok: !problems.length, problems, now: t, prices_at: pricesAt, coingecko_key: hasKey, sealing: Boolean(process.env.SOLANA_SEAL_KEY), latest_round: round ?? null },
    { status: problems.length ? 503 : 200 },
  );
});
