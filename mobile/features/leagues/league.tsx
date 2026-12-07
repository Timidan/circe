import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, Share, Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Screen } from '@/components/shell'
import { Button } from '@/components/ui'
import { FORMAT } from '@/features/leagues/leagues'
import { API, api, LeagueRow } from '@/lib/api'
import { useLeague, useMe } from '@/lib/queries'
import { color, type } from '@/lib/theme'

const num = [type.sans(16, '500'), { fontVariant: ['tabular-nums' as const], textAlign: 'right' as const, width: 64 }]
const head = [type.small, { textAlign: 'right' as const, width: 64 }]

/** One league: its table under its own rules, this week's matches, and the code that lets a friend in. */
export function LeagueScreen() {
  const code = String(useLocalSearchParams<{ code: string }>().code).toUpperCase()
  const query = useLeague(code)
  const player = useMe().data?.player
  const queryClient = useQueryClient()
  const join = useMutation({
    mutationFn: () => api(`/api/leagues/${code}/join`, {}),
    onSuccess: () => queryClient.invalidateQueries(),
  })
  const data = query.data
  const format = data?.league.rules.format
  // The last column is what the league is ranked by: match points, or points over the season.
  const last = (r: LeagueRow) => (format === 'h2h' ? String(r.match_points ?? 0) : r.season.toFixed(1))
  const games = data?.fixtures.filter((g) => g.away) ?? []

  return (
    <Screen stack refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Pressable
        accessibilityLabel="Back"
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => (router.canGoBack() ? router.back() : router.navigate('/leagues'))}
        style={{ height: 44, justifyContent: 'center', marginLeft: -8, width: 44 }}
      >
        <Icon name="left" size={24} />
      </Pressable>
      {data && format ? (
        <>
          <Text style={[type.display(36), { marginTop: 8 }]}>{data.league.name}</Text>
          <Text style={[type.sans(15, '400', color.soft), { marginTop: 8 }]}>
            {FORMAT[format]} · {data.members} {data.members === 1 ? 'player' : 'players'} · Week {data.round.id}
            {data.round.status === 'live' ? ', live' : data.round.status === 'final' ? ', final' : ', open for picks'}
          </Text>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 20 }}>
            <View style={{ flex: 1 }}>
              <Text style={type.small}>Code</Text>
              <Text selectable style={type.mono(22, '500')}>
                {data.league.code}
              </Text>
            </View>
            <Button
              kind="secondary"
              icon={<Icon name="share" size={20} />}
              title="Invite"
              onPress={() =>
                void Share.share({
                  message: `Join my circe league, ${data.league.name}. Code ${data.league.code}. ${API}/l/${data.league.code}`,
                })
              }
            />
          </View>
          {!data.joined ? (
            player ? (
              <Button
                disabled={join.isPending}
                title={join.isPending ? 'Joining' : 'Join this league'}
                onPress={() => join.mutate()}
                style={{ marginTop: 20 }}
              />
            ) : (
              <Button
                title="Pick your five to join"
                onPress={() => router.navigate('/pick')}
                style={{ marginTop: 20 }}
              />
            )
          ) : null}
          {join.isError ? (
            <Text style={[type.sans(15, '500', color.down), { marginTop: 12 }]}>{join.error.message}</Text>
          ) : null}

          <View style={{ flexDirection: 'row', marginTop: 32, paddingBottom: 8 }}>
            <Text style={[type.small, { flex: 1 }]}>Player</Text>
            {format === 'survivor' ? <Text style={head}>Lives</Text> : null}
            <Text style={head}>Week</Text>
            <Text style={head}>{format === 'h2h' ? 'Pts' : 'Total'}</Text>
          </View>
          {data.table.map((r) => {
            const out = format === 'survivor' && r.alive === false
            const tone = r.you ? color.volt : out ? color.soft : color.chalk
            return (
              <View
                key={r.nickname}
                style={{
                  alignItems: 'center',
                  borderTopColor: color.line,
                  borderTopWidth: 1,
                  flexDirection: 'row',
                  minHeight: 56,
                }}
              >
                <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'], width: 28 }]}>
                  {r.place}
                </Text>
                <Text numberOfLines={1} style={[type.sans(16, '500', tone), { flex: 1 }]}>
                  {r.you ? 'You' : r.nickname}
                  {out ? <Text style={type.small}> out</Text> : null}
                </Text>
                {format === 'survivor' ? <Text style={[num, { color: tone }]}>{out ? 0 : r.lives_left}</Text> : null}
                <Text style={[num, { color: color.soft, fontWeight: '400' }]}>{r.round?.toFixed(1) ?? '-'}</Text>
                <Text style={[num, { color: tone }]}>{last(r)}</Text>
              </View>
            )
          })}

          {games.length ? (
            <>
              <Text style={[type.sans(22, '500'), { marginBottom: 8, marginTop: 32 }]}>
                Week {data.round.id} matches
              </Text>
              {games.map((g) => (
                <View
                  key={`${g.home}-${g.away}`}
                  style={{
                    alignItems: 'center',
                    borderTopColor: color.line,
                    borderTopWidth: 1,
                    flexDirection: 'row',
                    gap: 8,
                    minHeight: 56,
                  }}
                >
                  <Text numberOfLines={1} style={[type.sans(16, '500'), { flex: 1 }]}>
                    {g.home}
                  </Text>
                  <Text style={[type.sans(16, '500'), { fontVariant: ['tabular-nums'] }]}>
                    {g.home_points?.toFixed(1) ?? '-'} – {g.away_points?.toFixed(1) ?? '-'}
                  </Text>
                  <Text numberOfLines={1} style={[type.sans(16, '500'), { flex: 1, textAlign: 'right' }]}>
                    {g.away}
                  </Text>
                </View>
              ))}
            </>
          ) : null}
        </>
      ) : (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 16 }]}>
          {query.isError ? query.error.message : 'Loading the league'}
        </Text>
      )}
    </Screen>
  )
}
