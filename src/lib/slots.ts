import { cg, hasKey } from "./coingecko.ts";
import { MIN_LIST, type Slot } from "./scoring.ts";

// The Solana list has two rules: the real one needs an API key, the other is what the keyless public API allows.
const SOL_RULES = {
  pools: "Tokens with the busiest trading pools on Solana that opened more than 90 days ago and hold at least $250,000, that Coingecko lists, leaving out blue chips, stablecoins and stock or fund tokens. Up to 15.",
  category: "The 15 largest tokens in Coingecko's Solana category worth $20 million to $2 billion, leaving out blue chips, stablecoins and wrapped copies. A provisional list: some of these also live on other chains.",
};
const SOL_CATEGORY_SOURCE = "/coins/markets?category=solana-ecosystem";

// Each slot's list is built by a fixed, published rule, never hand-picked. The rule text below is shown to players.
export const SLOT_INFO: Record<Slot, { title: string; rule: string }> = {
  blue: { title: "Blue-chip coin", rule: "The 15 largest coins by market value, leaving out stablecoins and wrapped or staked copies." },
  sol: { title: "Solana token", rule: hasKey ? SOL_RULES.pools : SOL_RULES.category },
  new: {
    title: "New on Solana",
    rule: "Solana tokens whose trading pool opened 7 to 90 days ago, with at least $100,000 of liquidity and $50,000 traded in a day, that Coingecko lists and whose token data looks safe: at least 1,000 holders, the top 10 holding 35% or less, and, where Coingecko has checked, nobody able to mint more or freeze wallets. Tokens that also trade in one of the 100 busiest Solana pools over 90 days old, stablecoins, stock tokens and wrapped or staked copies are left out. Up to 12, deepest first.",
  },
  stock: { title: "Stock", rule: "The 15 largest tokenized stocks with at least $500,000 traded in a day. Pre-IPO tokens of private companies are left out." },
  gold: {
    title: "Gold or fund",
    rule: "Tokenized gold, silver and other commodities, plus the 6 largest tokenized funds that are not leveraged, inverse, bond or cash funds and do not track something already in the list.",
  },
};

/**
 * The rule that built a list as it is stored. Lists are frozen once someone enters, so the Solana list on show
 * may have been built before the API key arrived; the rule shown must be the one that built it.
 */
export function ruleOf(slot: Slot, assets: { slot: string; source: string }[]): string {
  const stored = assets.find((a) => a.slot === slot);
  if (slot !== "sol" || !stored) return SLOT_INFO[slot].rule;
  return stored.source === SOL_CATEGORY_SOURCE ? SOL_RULES.category : SOL_RULES.pools;
}

export type Asset = {
  slot: Slot;
  key: string;
  kind: "coin" | "rwa";
  ref: string;
  name: string;
  symbol: string;
  image: string | null;
  note: string | null;
  source: string;
  price: number | null;
  change7d: number | null;
  /** Prices over the seven days before the list was built, oldest first, about every four hours. */
  spark?: number[] | null;
};

type Market = {
  id: string; symbol: string; name: string; image: string; current_price: number | null; market_cap: number | null;
  total_volume: number | null; price_change_percentage_7d_in_currency?: number | null;
  sparkline_in_7d?: { price?: number[] } | null;
};
type Rwa = {
  id: string; symbol: string; name: string; image: string | null;
  tokenized_market_data: {
    current_price: number | null; market_cap: number | null; total_volume: number | null; price_change_percentage_7d_in_currency?: number | null;
    sparkline_in_7d?: { price?: number[] } | null;
  } | null;
};
type Pools = {
  data: { attributes: { name: string; pool_created_at: string; reserve_in_usd: string; volume_usd: { h24?: string }; price_change_percentage?: { h24?: string } };
    relationships: { base_token: { data: { id: string } } } }[];
  included?: { attributes: { address: string; name: string; symbol: string; image_url: string | null; coingecko_coin_id: string | null } }[];
};
type TokenInfo = {
  mint_authority?: string | null; freeze_authority?: string | null; is_honeypot?: string | null;
  holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null } | null } | null;
};

/**
 * A new token's safety from Coingecko's on-chain data. An authority Coingecko has not checked (null) is allowed,
 * since many sound tokens show it; one it reports as live is not. Holder data must be there.
 */
export function looksSafe(t: TokenInfo): boolean {
  const top10 = Number(t.holders?.distribution_percentage?.top_10);
  return [t.mint_authority, t.freeze_authority].every((v) => v == null || v === "no") && t.is_honeypot !== "yes" &&
    (t.holders?.count ?? 0) >= 1000 && Number.isFinite(top10) && top10 <= 35;
}

/** The facts behind `looksSafe`, in plain words for the picker. The authority clause only when Coingecko checked both. */
export function safetyFacts(t: TokenInfo): string {
  const fixed = t.mint_authority === "no" && t.freeze_authority === "no";
  return `${(t.holders?.count ?? 0).toLocaleString("en-US")} holders, top 10 hold ${Math.round(Number(t.holders?.distribution_percentage?.top_10))}%` +
    (fixed ? ", nobody can mint more or freeze wallets" : "");
}

// Funds that move a multiple of their index, or against it, would top the list most weeks.
const GEARED = /\b\d(\.\d+)?x\b|ultra|\bbull\b|\bbear\b|inverse|leveraged/i;
// Bond, treasury and cash funds barely move, so they would finish mid-list every week: a pick with no story.
const CASH = /treasury|\bbonds?\b|t-bill|money market|floating rate|\bcash\b/i;
// Funds that track what another entry already tracks: gold and silver come in as commodities.
const TRACKS = /\b(gold|silver|s&p 500)\b/i;

/** The first `n` funds, largest first, leaving out geared funds, bond and cash funds, and repeats of what `held` already tracks. */
export function pickFunds<T extends { name: string }>(held: { name: string }[], funds: T[], n = 6): T[] {
  const taken = new Set(held.map((h) => h.name.match(TRACKS)?.[1].toLowerCase()));
  const out: T[] = [];
  for (const f of funds) {
    if (out.length === n) break;
    const tracks = f.name.match(TRACKS)?.[1].toLowerCase();
    if (GEARED.test(f.name) || CASH.test(f.name) || (tracks && taken.has(tracks))) continue;
    taken.add(tracks);
    out.push(f);
  }
  return out;
}

// How long a list response may be reused. A forced rebuild or a retry of an empty list passes 0 instead.
const LISTS = 6 * 3600;
// Copies and baskets rather than a coin of their own, including liquidity-pool tokens ("Jupiter Perps LP") that move like a fund.
const COPY = /wrapped|staked|staking|bridged|restaked|binance-peg|\bgold\b|tokenized|xstock|heloc|treasur|\bfund\b|institutional|liquidity|\blp\b|\bclo\b|loan|credit|yield/i;
const COPY_SYMBOLS = new Set(["wbtc", "weth", "steth", "wsteth", "weeth", "wbeth", "cbbtc", "lbtc", "btcb", "reth", "leo"]);

const isCopy = (m: { name: string; symbol: string }) =>
  COPY.test(m.name) || COPY_SYMBOLS.has(m.symbol.toLowerCase()) || (m.symbol.toLowerCase() !== "sol" && /sol$/i.test(m.symbol));

/** Coingecko's hourly sparkline cut to every fourth point: enough for a line 80 pixels wide. */
export function thin(prices: number[] | null | undefined, every = 4): number[] | null {
  const ok = (prices ?? []).filter((p) => Number.isFinite(p) && p > 0);
  if (ok.length < 2) return null;
  const out = ok.filter((_, i) => i % every === 0);
  if (out.at(-1) !== ok.at(-1)) out.push(ok.at(-1)!);
  return out;
}

const coin = (slot: Slot, m: Market, source: string, note: string | null = null): Asset => ({
  slot, key: m.id, kind: "coin", ref: m.id, name: m.name, symbol: m.symbol.toUpperCase(), image: m.image, note, source,
  price: m.current_price, change7d: m.price_change_percentage_7d_in_currency ?? null, spark: thin(m.sparkline_in_7d?.price),
});

const money = (n: number) =>
  n >= 1e12 ? `$${(n / 1e12).toFixed(2)}T` : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`;

type Listed = { id: string; mint: string; age: number; reserve: number; volume: number; name: string; symbol: string; image: string | null };

/**
 * Tokens seen as the base of Solana pools, deepest pool per token, that Coingecko lists as a coin. `complete` is false
 * when a page was refused or came back malformed: one bad page must not sink the build, but the caller may need to know.
 */
async function solanaPoolTokens(pages: string[], skip: Set<string>, taken: Set<string>, age: number): Promise<{ listed: Listed[]; complete: boolean }> {
  const seen = new Map<string, Listed>();
  let complete = true;
  for (const page of pages) {
    const res = await cg<Pools>(`${page}include=base_token`, age).catch(() => null);
    if (!Array.isArray(res?.data)) {
      complete = false;
      continue;
    }
    const tokens = new Map((res.included ?? []).map((t) => [t.attributes?.address, t.attributes]));
    for (const p of res.data) {
      const base = p.relationships?.base_token?.data?.id;
      const token = base ? tokens.get(base.replace(/^solana_/, "")) : undefined;
      const id = token?.coingecko_coin_id;
      if (!token?.symbol || !token.name || !p.attributes) continue;
      // Stock tokens by symbol (AAPLx, AAPLon, BRK.Bx) and by id (Backpack securities, xStocks, pre-IPO tokens), and
      // bridged, wrapped or staked copies whose names do not say so.
      if (!token || !id || skip.has(id) || taken.has(token.symbol.toLowerCase()) || isCopy(token) || /usd/i.test(token.symbol)) continue;
      if (/^[A-Z]{1,5}(\.[A-Z])?(x|on)$/.test(token.symbol) || NOT_NEW.test(id)) continue;
      const reserve = Number(p.attributes.reserve_in_usd);
      const prev = seen.get(id);
      if (prev && prev.reserve >= reserve) continue;
      seen.set(id, {
        id, mint: token.address, reserve, volume: Number(p.attributes.volume_usd?.h24 ?? 0), name: token.name, symbol: token.symbol, image: token.image_url,
        age: (Date.now() - Date.parse(p.attributes.pool_created_at)) / 86_400_000,
      });
    }
  }
  return { listed: [...seen.values()], complete };
}

// Both Solana lists ask Coingecko's pool filter for exactly their rule. (The busiest-pools pages are mostly day-old
// copycat coins with no liquidity.) The filter needs a key: without one, Solana token falls back to Coingecko's
// category below and New on Solana stays empty.
const ESTABLISHED = "/onchain/pools/megafilter?networks=solana&pool_created_hour_min=2160&reserve_in_usd_min=250000&checks=on_coingecko&sort=h24_volume_usd_desc";
const FRESH = "/onchain/pools/megafilter?networks=solana&pool_created_hour_min=168&pool_created_hour_max=2160&reserve_in_usd_min=100000&h24_volume_usd_min=50000&checks=on_coingecko&sort=h24_volume_usd_desc";
const pagesOf = (filter: string, n: number) => Array.from({ length: n }, (_, i) => `${filter}&page=${i + 1}&`);
// Coingecko ids of things that are not new Solana tokens: stock and pre-IPO tokens, and bridged, wrapped or staked copies.
const NOT_NEW = /securities|xstock|prestock|bridged|wrapped|staked/i;

async function withPrices(slot: Slot, listed: Listed[], source: string, note: (l: Listed) => string, age: number): Promise<Asset[]> {
  if (!listed.length) return [];
  const res = await cg<Market[]>(`/coins/markets?vs_currency=usd&ids=${listed.map((l) => l.id).join(",")}&price_change_percentage=7d&sparkline=true`, age);
  const byId = new Map(res.map((m) => [m.id, m]));
  return listed.flatMap((l) => {
    const m = byId.get(l.id);
    return m && m.current_price != null ? [coin(slot, { ...m, name: l.name, image: l.image ?? m.image }, source, note(l))] : [];
  });
}

async function cryptoSlots(age: number, rwaSymbols: Set<string>): Promise<Asset[]> {
  const markets = "/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=";
  const stable = await cg<Market[]>(`${markets}250&page=1&category=stablecoins`, age);
  const stableIds = new Set(stable.map((m) => m.id));
  const top = (await cg<Market[]>(`${markets}100&page=1&price_change_percentage=7d&sparkline=true`, age))
    .filter((m) => !stableIds.has(m.id) && !isCopy(m) && m.current_price != null)
    .slice(0, 15);
  const blue = top.map((m) => coin("blue", m, "/coins/markets", `${money(m.market_cap ?? 0)} market value`));

  const skip = new Set([...stableIds, ...top.map((m) => m.id)]);
  // A Solana copy of a blue chip, or a stock or fund token, has its own Coingecko id, so it is caught by its symbol.
  const taken = new Set([...rwaSymbols, ...top.map((m) => m.symbol.toLowerCase())]);
  let sol: Asset[];
  // Whether all 5 pages of the busiest older pools came back. New on Solana is only built when they did, so a busy old
  // token cannot pass as new. An old token outside those 100 pools can; the rule text says so.
  let oldPoolsKnown = false;
  if (hasKey) {
    const { listed: established, complete } = await solanaPoolTokens(pagesOf(ESTABLISHED, 5), skip, taken, age);
    oldPoolsKnown = complete;
    const busy = established
      .filter((l) => l.age > 90 && l.reserve >= 250_000)
      .sort((a, b) => b.volume - a.volume)
      .slice(0, 15);
    sol = await withPrices("sol", busy, "/onchain/pools/megafilter", (l) => `${money(l.volume)} traded today on Solana`, age);
    // A token that already trades in a pool over 90 days old is not new, whatever the age of its newest pool.
    for (const l of established) skip.add(l.id);
  } else {
    // ponytail: without a key the pool list is refused, so fall back to Coingecko's Solana category. It includes
    // tokens that live on several chains. Set COINGECKO_API_KEY to get the pool-based rule that players are shown.
    sol = (await cg<Market[]>(`${markets}250&page=1&category=solana-ecosystem&price_change_percentage=7d&sparkline=true`, age))
      .filter((m) => !skip.has(m.id) && !isCopy(m) && !/usd|btc/i.test(m.symbol) && m.current_price != null)
      .filter((m) => (m.market_cap ?? 0) >= 20e6 && (m.market_cap ?? 0) <= 2e9)
      .slice(0, 15)
      .map((m) => coin("sol", m, SOL_CATEGORY_SOURCE, `${money(m.market_cap ?? 0)} market value`));
  }

  for (const a of sol) skip.add(a.key);
  const candidates = (oldPoolsKnown ? (await solanaPoolTokens(pagesOf(FRESH, 5), skip, taken, age)).listed : [])
    .filter((l) => l.age >= 7 && l.age <= 90 && l.reserve >= 100_000 && l.volume >= 50_000)
    .sort((a, b) => b.reserve - a.reserve);
  const fresh: Listed[] = [];
  const facts = new Map<string, string>();
  for (const l of candidates) {
    if (fresh.length === 12) break;
    // A token whose data cannot be fetched is left out: the list fails closed and is retried while it is empty.
    const info = await cg<{ data?: { attributes?: TokenInfo } }>(`/onchain/networks/solana/tokens/${l.mint}/info`, age).catch(() => null);
    if (info?.data?.attributes && looksSafe(info.data.attributes)) {
      fresh.push(l);
      facts.set(l.id, safetyFacts(info.data.attributes));
    }
  }
  const fresher = await withPrices("new", fresh, "/onchain/pools/megafilter",
    (l) => `Pool opened ${Math.round(l.age)} days ago, ${money(l.reserve)} liquidity. ${facts.get(l.id)}`, age);
  return [...blue, ...sol, ...fresher];
}

async function rwaSlots(age: number): Promise<{ assets: Asset[]; symbols: Set<string> }> {
  const get = (type: string, n: number) =>
    cg<Rwa[]>(`/rwas/markets?asset_type=${type}&order=market_cap_desc&per_page=${n}&page=1&price_change_percentage=7d&sparkline=true`, age);
  const live = (min: number) => (r: Rwa) => r.tokenized_market_data?.current_price != null && (r.tokenized_market_data.total_volume ?? 0) >= min;
  const rwa = (slot: Slot, r: Rwa, label: string): Asset => ({
    slot, key: r.id, kind: "rwa", ref: r.id, name: r.name, symbol: r.symbol.toUpperCase(), image: r.image,
    note: `${label}, ${money(r.tokenized_market_data!.total_volume ?? 0)} traded today`, source: "/rwas/markets",
    price: r.tokenized_market_data!.current_price, change7d: r.tokenized_market_data!.price_change_percentage_7d_in_currency ?? null,
    spark: thin(r.tokenized_market_data!.sparkline_in_7d?.price),
  });
  const allStocks = await get("stock", 40);
  const allFunds = await get("etf", 40);
  const commodities = (await get("commodity", 20)).filter(live(0));
  // A pre-IPO token tracks a private company's last funding round, not a share anyone can buy on an exchange.
  const stocks = allStocks.filter((r) => !/pre-?ipo/i.test(`${r.id} ${r.name}`)).filter(live(500_000)).slice(0, 15);
  const funds = pickFunds(commodities, allFunds.filter(live(100_000)));
  return {
    assets: [
      ...stocks.map((r) => rwa("stock", r, "Tokenized stock")),
      ...commodities.map((r) => rwa("gold", r, "Tokenized commodity")),
      ...funds.map((r) => rwa("gold", r, "Tokenized fund")),
    ],
    symbols: new Set([...allStocks, ...allFunds, ...commodities].map((r) => r.symbol.toLowerCase())),
  };
}

/** Build all five lists from Coingecko. About a dozen calls; slow without a key, so run it from a job, never a page. `fresh` skips the cache. */
export async function buildLists(fresh = false): Promise<Asset[]> {
  const age = fresh ? 0 : LISTS;
  const rwa = await rwaSlots(age);
  const all = [...(await cryptoSlots(age, rwa.symbols)), ...rwa.assets];
  // A list shorter than this sits the week out, and the engine asks for it again while nobody has entered.
  return all.filter((a) => all.filter((b) => b.slot === a.slot).length >= MIN_LIST);
}


/** Current USD price for each asset, keyed by asset key. Missing prices are left out. */
export async function prices(assets: { key: string; kind: string; ref: string }[], maxAgeSeconds = 60): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const coins = assets.filter((a) => a.kind === "coin");
  const rwas = assets.filter((a) => a.kind === "rwa");
  if (coins.length) {
    const res = await cg<Record<string, { usd?: number }>>(
      `/simple/price?ids=${coins.map((a) => a.ref).join(",")}&vs_currencies=usd&precision=full`, maxAgeSeconds);
    for (const a of coins) if (res[a.ref]?.usd != null) out[a.key] = res[a.ref].usd!;
  }
  if (rwas.length) {
    const res = await cg<Rwa[]>(`/rwas/markets?ids=${rwas.map((a) => a.ref).join(",")}&per_page=250`, maxAgeSeconds);
    const byId = new Map(res.map((r) => [r.id, r.tokenized_market_data?.current_price]));
    for (const a of rwas) if (byId.get(a.ref) != null) out[a.key] = byId.get(a.ref)!;
  }
  return out;
}
