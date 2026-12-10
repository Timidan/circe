// circe's own server is the app's only source of data. The Coingecko key lives there, never in the APK.
// EXPO_PUBLIC_API_URL points a development build at a local server (http://localhost:3220 through `adb reverse`).
export const API = (process.env.EXPO_PUBLIC_API_URL ?? 'https://circe.timidan.xyz').replace(/\/+$/, '')

/** Coingecko's credit, in the wording and with the link its attribution guide asks for. Shown wherever its data is. */
export const ATTRIBUTION = 'Powered by Coingecko API'
export const ATTRIBUTION_URL = 'https://www.coingecko.com/en/api?utm_source=circe&utm_medium=referral'

/** A refusal from the server, in words the player can read (the server writes them). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/**
 * One JSON call. The player is a cookie (`lb_player`) that Android's cookie store keeps between launches. The server
 * refuses a state-changing request whose Origin is another site, so every request names the server's own origin.
 */
export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(API + path, {
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        Origin: API,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      method: body === undefined ? 'GET' : 'POST',
    })
  } catch {
    throw new ApiError('No connection. Check the network and try again.', 0)
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || !data) throw new ApiError(data?.error ?? 'Something went wrong on our side. Try again.', res.status)
  return data
}

export type Slot = 'blue' | 'sol' | 'new' | 'stock' | 'gold'
export type Chip = 'triple' | 'shield'

export type Asset = {
  key: string
  name: string
  symbol: string
  image: string | null
  note: string | null
  price: number | null
  change_7d: number | null
  /** Its move over the last 24 hours, in percent. Missing on a server that predates it. */
  change_24h?: number | null
  /** Coingecko's last 7 days, once the server sends it (SERVER-NEEDS.md, 3). */
  spark?: number[] | null
}

/** Where an asset is trending now: Coingecko's search trending, or Solana's trending pools. Keyed by asset key. */
export type Trending = { trending: Record<string, 'coingecko' | 'solana'> }

/** One asset's market from Coingecko. Changes are in percent; a tokenized stock or fund has no chart or pool. */
export type AssetMarket = {
  market_cap: number | null
  volume_24h: number | null
  change_24h: number | null
  change_30d: number | null
  rank: number | null
  from_high: number | null
  chart_30d: number[] | null
  pool: {
    name: string
    dex: string | null
    liquidity: number | null
    volume_24h: number | null
    buys: number
    sells: number
    buyers: number
    sellers: number
  } | null
}

export type List = { slot: Slot; title: string; rule: string; assets: Asset[] }

export type RoundView = {
  id: number
  season: number
  deadline: number
  ends_at: number
  status: 'open' | 'live' | 'final'
}

export type Player = { id: string; nickname: string; wallet?: string | null }

export type OwnSquad = {
  id: string
  round: number
  picks: Partial<Record<Slot, string>>
  captain: Slot
  vice: Slot | null
  chip: Chip | null
  guess: number | null
  carried: boolean
  updated_at: number
}

/** `GET /api/round`: the week open for picks. */
export type OpenRound = {
  /** The server's clock, in seconds. Countdowns run from it, not from the phone's clock. */
  now: number
  round: RoundView & { lists_ready: boolean }
  lists: List[]
  me: { player: Player; squad: OwnSquad | null; chips: Record<Chip, number>; streak: number } | null
  attribution: string
}

export type LeagueRef = { code: string; name: string; rules: Record<string, unknown> }

/** `GET /api/me`: who this phone is. Only `player` is sent for a visitor, as null. */
export type Me = {
  player: Player | null
  streak?: number
  chips?: Record<Chip, number>
  leagues?: LeagueRef[]
  trophies?: Trophy[]
}

/** A trophy, once the server sends them (SERVER-NEEDS.md, 4). `league` is null for the circe-wide one. */
export type Trophy = {
  round: number
  league: string | null
  kind: 'week' | 'season'
  points: number
  /** The league's id ('' for all of circe), and the Solana asset once minted. Missing on an older server. */
  league_id?: string
  mint?: string | null
}

/** One row of a week's table. Picks and the rest appear once the deadline has passed. */
export type TableRow = {
  place: number | null
  nickname: string
  total: number | null
  carried: boolean
  squad_id?: string
  picks?: Partial<Record<Slot, string>>
  captain?: Slot
  vice?: Slot | null
  chip?: Chip | null
  guess?: number | null
  /** Per-pick scoring breakdown, once the server sends it (SERVER-NEEDS.md, 2). */
  parts?: Partial<Record<Slot, { points: number; times: number; bonus: number; void: boolean }>>
  /** Slot that actually wore the armband (vice when captain had no price), once the server sends it. */
  armband?: Slot | null
  /** The cookie's own player, once the server marks the row (SERVER-NEEDS.md, 2). Until then rows match by nickname. */
  you?: boolean
}

/** A benchmark squad of the first asset on each list, already sent by `GET /api/rounds/{id}`. */
export type Benchmark = {
  name: string
  picks: Partial<Record<Slot, string>>
  captain: Slot
  total: number
}

/** The largest coin's weekly move, used to separate level scores. */
export type TieBreak = {
  question: string
  actual: number | null
}

/** One asset's week: where it started, where it is, its move as a fraction, and what its place in its list pays. */
export type WeekAsset = {
  slot: Slot
  key: string
  name: string
  symbol: string
  image: string | null
  price_start: number | null
  price: number | null
  change: number | null
  points: number | null
  share: number
  /** Its move over the last 24 hours, in percent. Live weeks only. */
  change_24h?: number | null
}

/** A week's fingerprint on Solana: the root, how many squads it covers, and the transaction that carries it. */
export type Seal = { root: string | null; squads: number | null; transaction: string | null; rpc: string }

/** `GET /api/rounds/{id}`: one week as everyone may see it. */
export type RoundDetail = {
  round: RoundView
  table: TableRow[]
  benchmark?: Benchmark | null
  tie_break?: TieBreak | null
  assets: WeekAsset[]
  winners?: Partial<Record<Slot, string | null>> | null
  seal: Seal | null
  results_seal: Seal | null
}

/** `GET /api/rounds/{id}/race`: every squad's points through the week, `x` running 0 to 1. */
export type Race = {
  x: number[]
  runners: { id: string; name: string; values: number[]; total: number | null; me?: boolean }[]
}

/** A transaction on Solana Explorer, on the cluster the seal was sent to. */
export function explorerUrl(signature: string, rpc: string): string {
  const cluster = /devnet/.test(rpc)
    ? '?cluster=devnet'
    : /testnet/.test(rpc)
      ? '?cluster=testnet'
      : /mainnet/.test(rpc)
        ? ''
        : `?cluster=custom&customUrl=${encodeURIComponent(rpc)}`
  return `https://explorer.solana.com/tx/${signature}${cluster}`
}

/** "devnet", "testnet" or "" for mainnet: which Solana network a seal was written to. */
export const networkOf = (rpc: string) =>
  /devnet/.test(rpc) ? 'devnet' : /testnet/.test(rpc) ? 'testnet' : /mainnet/.test(rpc) ? '' : 'local chain'

export type LeagueRules = {
  format: 'classic' | 'h2h' | 'survivor'
  captain: string
  vice: string
  chips: boolean
  differential: boolean
  median: boolean
  lives: number
  /** Only players whose wallet holds a Seeker Genesis Token may join. Missing on an older server. */
  seeker?: boolean
}

/** One row of a league's table. Head to head adds the match record; survivor adds lives. */
export type LeagueRow = {
  place: number
  you: boolean
  nickname: string
  /** This week's points under the league's rules, once the player has a squad in it. */
  round: number | null
  season: number
  match_points?: number
  lives_left?: number
  alive?: boolean
}

/** `GET /api/leagues/{code}`: a league's table and this week's matches. */
export type LeagueDetail = {
  league: { code: string; name: string; rules: LeagueRules; start_round: number; owner: string | null }
  round: RoundView
  members: number
  joined: boolean
  table: LeagueRow[]
  fixtures: { home: string; home_points: number | null; away: string | null; away_points: number | null }[]
}

/** `GET /api/assets?round=&key=`: one asset of one week's lists, for its panel. */
export type AssetDetail = {
  name: string
  symbol: string
  image: string | null
  slot: Slot
  list: string
  rule: string
  note: string | null
  price: number | null
  change_7d: number | null
  spark: number[] | null
  /** Coingecko's own page for a coin. Tokenized stocks and funds have none. */
  link: string | null
  week: {
    round: number
    final: boolean
    start: number | null
    price: number | null
    moved: number | null
    at: number | null
    size: number
    points: number | null
    picked: number
    best: { name: string; moved: number; self: boolean } | null
    middle: number | null
    /** The asset's prices through the week, once the server sends them (SERVER-NEEDS.md, 2). */
    path?: number[] | null
  } | null
}

/** A player's public record: their weeks once locked, each with its Solana seals, and their trophies. */
export type PlayerRecord = {
  nickname: string
  wallet_linked: boolean
  rpc: string
  summary: { weeks: number; wins: number; top3: number; best: number | null; points: number }
  weeks: {
    round: number
    status: 'live' | 'final'
    place: number
    of: number
    total: number | null
    squad_id: string
    captain: Slot
    chip: Chip | null
    picks: { slot: Slot; key: string; symbol: string; name: string; image: string | null }[]
    seal_tx: string | null
    results_tx: string | null
  }[]
  trophies: {
    round_id: number
    league_id: string
    league: string | null
    kind: 'week' | 'season'
    points: number
    mint: string | null
  }[]
}
