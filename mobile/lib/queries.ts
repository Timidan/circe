import { useQuery } from '@tanstack/react-query'
import { syncClock } from '@/components/ui'
import { api, Me, OpenRound } from '@/lib/api'

/** The week open for picks: its deadline, its five lists and, for a signed-in player, their squad. */
export function useOpenRound() {
  return useQuery({
    queryFn: async () => {
      const round = await api<OpenRound>('/api/round')
      syncClock(round.now)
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
