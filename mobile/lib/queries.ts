import { useQuery } from '@tanstack/react-query'
import { syncClock } from '@/components/ui'
import { syncReminders } from '@/lib/reminders'
import {
  api,
  ApiError,
  AssetDetail,
  AssetMarket,
  LeagueDetail,
  Me,
  OpenRound,
  PlayerRecord,
  Race,
  RoundDetail,
  Trending,
} from '@/lib/api'

/** The week open for picks: its deadline, its five lists and, for a signed-in player, their squad. */
export function useOpenRound() {
  return useQuery({
    queryFn: async () => {
      const round = await api<OpenRound>('/api/round')
      syncClock(round.now)
      // The phone's own deadline reminders follow what the server just said. A failure here never hides the week.
      void syncReminders(round).catch(() => {})
      return round
    },
    queryKey: ['round'],
    // The server refreshes prices every five minutes; asking more often only repeats the same numbers.
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  })
}

/** Who this phone is signed in as, with their streak, boosts and leagues. `player` is null for a visitor. */
export function useMe() {
  return useQuery({ queryFn: () => api<Me>('/api/me'), queryKey: ['me'], staleTime: 60_000 })
}

/** One week's table, assets and seals. Null when there is no such week yet (before the first deadline). */
export function useRound(id: number | undefined) {
  return useQuery({
    enabled: !!id && id > 0,
    queryFn: () =>
      api<RoundDetail>(`/api/rounds/${id}`).catch((e) =>
        e instanceof ApiError && e.status === 404 ? null : Promise.reject(e),
      ),
    queryKey: ['rounds', id],
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  })
}

/** The week as a race. Null while the server has no such route, or before the deadline. */
export function useRace(id: number | undefined) {
  return useQuery({
    enabled: !!id && id > 0,
    queryFn: () =>
      api<Race>(`/api/rounds/${id}/race`).catch((e) =>
        e instanceof ApiError && e.status === 404 ? null : Promise.reject(e),
      ),
    queryKey: ['race', id],
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  })
}

/** A league's table and this week's matches, as the cookie's player sees it. */
export function useLeague(code: string | undefined) {
  return useQuery({
    enabled: !!code,
    queryFn: () => api<LeagueDetail>(`/api/leagues/${code}`),
    queryKey: ['league', code],
    staleTime: 60_000,
  })
}

/** A 404 from a route an older server lacks reads as "nothing yet", so the screen just leaves that part out. */
const orNull = <T>(path: string) =>
  api<T>(path).catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e)))

/** The Coingecko ids the signed-in player's own wallet holds on Solana. Empty for a visitor or an unlinked player. */
export function useHoldings(signedIn: boolean) {
  return useQuery({
    enabled: signedIn,
    queryFn: async () => new Set((await orNull<{ held: string[] }>('/api/wallet/holdings'))?.held ?? []),
    queryKey: ['holdings'],
    staleTime: 10 * 60_000,
  })
}

/** Which assets in this week's lists are trending on Coingecko or in Solana's pools. */
export function useTrending() {
  return useQuery({
    queryFn: async () => (await orNull<Trending>('/api/market/trending'))?.trending ?? {},
    queryKey: ['trending'],
    staleTime: 15 * 60_000,
  })
}

/** One asset's 30 days, size and trading from Coingecko. Null on an older server. */
export function useAssetMarket(round: number, key: string) {
  return useQuery({
    queryFn: () => orNull<AssetMarket>(`/api/assets/market?round=${round}&key=${encodeURIComponent(key)}`),
    queryKey: ['asset-market', round, key],
    staleTime: 10 * 60_000,
  })
}

/** One asset's panel. Null where the server has no such route yet or the asset is not in that week's lists. */
export function useAsset(round: number, key: string) {
  return useQuery({
    queryFn: () =>
      api<AssetDetail>(`/api/assets?round=${round}&key=${encodeURIComponent(key)}`).catch((e) =>
        e instanceof ApiError && e.status === 404 ? null : Promise.reject(e),
      ),
    queryKey: ['asset', round, key],
    staleTime: 60_000,
  })
}

/** A player's public record. Null on an older server or for a name nobody has. */
export function useRecord(nickname: string | undefined) {
  return useQuery({
    enabled: !!nickname,
    queryFn: () => orNull<PlayerRecord>(`/api/players/${encodeURIComponent(nickname!)}`),
    queryKey: ['record', nickname],
    staleTime: 60_000,
  })
}
