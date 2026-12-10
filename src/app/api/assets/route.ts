import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { getRound, priceSeries, roundAssets, standing, type RoundAsset } from "@/lib/rounds";
import { change } from "@/lib/scoring";
import { SLOT_INFO, ruleOf } from "@/lib/slots";
import { thin } from "@/lib/views";

/**
 * One asset from one week's lists, for its panel: what it is, its last 7 days, the rule of its list and, once the week
 * is scoring, where it stands in that list. `?round=1&key=bitcoin`. Nothing here is anyone's pick: how many squads
 * chose it is only sent after the deadline.
 */
export const GET = route(async (request: Request) => {
  const q = new URL(request.url).searchParams;
  const round = getRound(Number(q.get("round")));
  const assets = round ? roundAssets(round.id) : [];
  const a = assets.find((x) => x.key === q.get("key"));
  if (!round || !a) throw new UserError("That asset is not in this week's lists.", 404);
  const points = standing(round);
  const final = round.status === "final";
  const endOf = (x: RoundAsset) => (final ? x.price_final : (x.price_now ?? x.price_lock));
  const list = assets.filter((x) => x.slot === a.slot);
  const moves = list.map((x) => ({ name: x.name, key: x.key, moved: change(x.price_lock, endOf(x)) })).filter((m): m is { name: string; key: string; moved: number } => m.moved != null);
  const sorted = moves.map((m) => m.moved).sort((p, r) => p - r);
  const mine = points?.[a.slot]?.[a.key] ?? null;
  const inList = Object.values(points?.[a.slot] ?? {});
  const best = moves.reduce<(typeof moves)[number] | null>((top, m) => (!top || m.moved > top.moved ? m : top), null);
  return Response.json({
    name: a.name, symbol: a.symbol, image: a.image, slot: a.slot, list: SLOT_INFO[a.slot].title, rule: ruleOf(a.slot, assets), note: a.note,
    price: a.price_now ?? a.price_listed, change_7d: a.change_7d, spark: a.spark ? (JSON.parse(a.spark) as number[]) : null,
    // Coingecko's own page for the coin. Tokenized stocks and funds have no page address we can build.
    link: a.kind === "coin" ? `https://www.coingecko.com/en/coins/${encodeURIComponent(a.ref)}` : null,
    week: points
      ? {
          round: round.id, final, start: a.price_lock, price: endOf(a), moved: change(a.price_lock, endOf(a)),
          // Its prices through the week so far, from `start` to `price`: enough of them to draw a small chart.
          path: thin(
            [a.price_lock, ...priceSeries(round.id, round.starts_at, [a.key]).filter((p) => p.t >= round.starts_at).map((p) => p.price[a.key]), endOf(a)].filter((v): v is number => v != null),
            60,
          ),
          at: mine == null ? null : 1 + inList.filter((p) => p > mine).length, size: inList.length, points: mine, picked: a.picked,
          best: best && { name: best.name, moved: best.moved, self: best.key === a.key },
          middle: sorted.length ? (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2 : null,
        }
      : null,
  });
});
