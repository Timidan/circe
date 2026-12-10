import { cg } from "./coingecko.ts";
import type { RoundAsset } from "./rounds.ts";
import { thin } from "./slots.ts";

// What Coingecko says about the market around this week's lists, beyond the prices the game scores on: what is
// trending, and one asset's month, size and trading. Every call is cached, so a page never waits on more than one.

type Trending = { coins?: { item: { id: string; market_cap_rank: number | null } }[] };
type TrendingPools = { included?: { attributes?: { coingecko_coin_id: string | null } }[] };

/**
 * Coingecko ids trending now, with where: Coingecko's own search trending list (coins people look up most), or
 * Solana's trending pools on GeckoTerminal. A coin in both keeps the first.
 */
export async function trending(): Promise<Map<string, "coingecko" | "solana">> {
  const [search, pools] = await Promise.all([
    cg<Trending>("/search/trending", 900).catch(() => null),
    cg<TrendingPools>("/onchain/networks/solana/trending_pools?include=base_token&page=1", 900).catch(() => null),
  ]);
  const out = new Map<string, "coingecko" | "solana">();
  for (const c of search?.coins ?? []) out.set(c.item.id, "coingecko");
  for (const t of pools?.included ?? []) {
    const id = t.attributes?.coingecko_coin_id;
    if (id && !out.has(id)) out.set(id, "solana");
  }
  return out;
}

type Coin = {
  platforms?: Record<string, string>;
  market_data?: {
    market_cap_rank: number | null; price_change_percentage_24h: number | null; price_change_percentage_30d: number | null;
    ath_change_percentage?: { usd?: number }; market_cap?: { usd?: number }; total_volume?: { usd?: number };
  };
};
type Pool = {
  attributes?: { name: string; reserve_in_usd: string; volume_usd?: { h24?: string }; transactions?: { h24?: { buys: number; sells: number; buyers: number; sellers: number } } };
  relationships?: { dex?: { data?: { id: string } } };
};
type Rwa = { tokenized_market_data: { market_cap: number | null; total_volume: number | null; price_change_percentage_24h_in_currency?: number | null; price_change_percentage_30d_in_currency?: number | null } | null };

const num = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * One asset's market from Coingecko: its 30 days (coins only; tokenized stocks and funds have no chart route), size,
 * the day's trading, how far it sits below its high, and for a Solana token its deepest pool's last 24 hours.
 */
export async function assetMarket(a: Pick<RoundAsset, "kind" | "ref" | "slot">) {
  if (a.kind === "rwa") {
    const [r] = await cg<Rwa[]>(`/rwas/markets?ids=${encodeURIComponent(a.ref)}&per_page=1&price_change_percentage=24h,30d`, 600);
    const m = r?.tokenized_market_data;
    return {
      market_cap: num(m?.market_cap), volume_24h: num(m?.total_volume), change_24h: num(m?.price_change_percentage_24h_in_currency),
      change_30d: num(m?.price_change_percentage_30d_in_currency), rank: null, from_high: null, chart_30d: null, pool: null,
    };
  }
  const id = encodeURIComponent(a.ref);
  const [coin, chart] = await Promise.all([
    cg<Coin>(`/coins/${id}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`, 600),
    cg<{ prices?: [number, number][] }>(`/coins/${id}/market_chart?vs_currency=usd&days=30`, 3600).catch(() => null),
  ]);
  const m = coin.market_data;
  const mint = coin.platforms?.solana;
  // The deepest pool is where a Solana token's day of trading shows: buys against sells, and who made them.
  const pools = mint && (a.slot === "sol" || a.slot === "new")
    ? await cg<{ data?: Pool[] }>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`, 600).catch(() => null)
    : null;
  const top = pools?.data?.[0];
  const day = top?.attributes?.transactions?.h24;
  return {
    market_cap: num(m?.market_cap?.usd), volume_24h: num(m?.total_volume?.usd), change_24h: num(m?.price_change_percentage_24h),
    change_30d: num(m?.price_change_percentage_30d), rank: m?.market_cap_rank ?? null, from_high: num(m?.ath_change_percentage?.usd),
    chart_30d: thin((chart?.prices ?? []).map(([, p]) => p), 12),
    pool: top?.attributes && day
      ? {
          name: top.attributes.name, dex: top.relationships?.dex?.data?.id ?? null, liquidity: num(top.attributes.reserve_in_usd),
          volume_24h: num(top.attributes.volume_usd?.h24), buys: day.buys, sells: day.sells, buyers: day.buyers, sellers: day.sellers,
        }
      : null,
  };
}
