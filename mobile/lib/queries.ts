import { useQuery } from '@tanstack/react-query'
import { syncClock } from '@/components/ui'
import { syncReminders } from '@/lib/reminders'
import { api, ApiError, AssetDetail, LeagueDetail, Me, OpenRound, Race, RoundDetail } from '@/lib/api'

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
