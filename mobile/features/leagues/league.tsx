import Clipboard from '@react-native-clipboard/clipboard'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, Share, Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Screen } from '@/components/shell'
import { Button, Disclaimer } from '@/components/ui'
import { FORMAT } from '@/features/leagues/leagues'
import { API, api, LeagueRow } from '@/lib/api'
import { useLeague, useMe } from '@/lib/queries'
import { color, type } from '@/lib/theme'

const num = [type.sans(16, '500'), { fontVariant: ['tabular-nums' as const], textAlign: 'right' as const, width: 56 }]
const livesNum = [
  type.sans(16, '500'),
  { fontVariant: ['tabular-nums' as const], textAlign: 'right' as const, width: 44 },
]
const head = [type.small, { textAlign: 'right' as const, width: 56 }]
const livesHead = [type.small, { textAlign: 'right' as const, width: 44 }]

/** One league: its table under its own rules, this week's matches, and the code that lets a friend in. */
export function LeagueScreen() {
  const code = String(useLocalSearchParams<{ code: string }>().code).toUpperCase()
  const query = useLeague(code)
  const player = useMe().data?.player
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)
  const join = useMutation({
    mutationFn: () => api(`/api/leagues/${code}/join`, {}),
    onSuccess: () => queryClient.invalidateQueries(),
  })
  const data = query.data
  const format = data?.league.rules.format
  // The last column is what the league is ranked by: match points, or points over the season.
  const last = (r: LeagueRow) => (format === 'h2h' ? String(r.match_points ?? 0) : r.season.toFixed(1))
  const games = data?.fixtures.filter((g) => g.away) ?? []

  function copyCode(value: string) {
    Clipboard.setString(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Screen
      stack
      onBack={() => (router.canGoBack() ? router.back() : router.navigate('/leagues'))}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {data && format ? (
        <>
          <Text style={[type.display(36), { marginTop: 8 }]}>{data.league.name}</Text>
          <Text style={[type.sans(15, '400', color.soft), { marginTop: 8 }]}>
            {FORMAT[format]}
            {data.league.rules.seeker ? ' · Seeker owners only' : ''} · {data.members}{' '}
            {data.members === 1 ? 'player' : 'players'} · Week {data.round.id}
            {data.round.status === 'live' ? ', live' : data.round.status === 'final' ? ', final' : ', open for picks'}
          </Text>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 20 }}>
            <Pressable
              accessibilityLabel={`Copy league code ${data.league.code}`}
              accessibilityRole="button"
              onPress={() => copyCode(data.league.code)}
              style={{ flex: 1, justifyContent: 'center', minHeight: 44 }}
            >
              <Text style={type.small}>{copied ? 'Copied' : 'Code'}</Text>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
                <Text selectable style={type.mono(22, '500')}>
                  {data.league.code}
                </Text>
                <Icon name={copied ? 'check' : 'copy'} size={16} tone={copied ? color.up : color.soft} />
              </View>
            </Pressable>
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
            <Text accessibilityRole="alert" style={[type.sans(15, '500', color.down), { marginTop: 12 }]}>
              {join.error.message}
            </Text>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 4, marginTop: 32, paddingBottom: 8 }}>
            <Text style={[type.small, { flex: 1 }]}>Player</Text>
            {format === 'survivor' ? <Text style={livesHead}>Lives</Text> : null}
            <Text style={head}>Week</Text>
            <Text style={head}>{format === 'h2h' ? 'Points' : 'Total'}</Text>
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
                  gap: 4,
                  minHeight: 56,
                }}
              >
                <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'], minWidth: 24 }]}>
                  {r.place}
                </Text>
                <Text numberOfLines={1} style={[type.sans(16, '500', tone), { flex: 1, minWidth: 0 }]}>
                  {r.you ? 'You' : r.nickname}
                  {out ? <Text style={type.small}> out</Text> : null}
                </Text>
                {format === 'survivor' ? (
                  <Text style={[livesNum, { color: tone }]}>{out ? 0 : r.lives_left}</Text>
                ) : null}
                <Text style={[num, { color: color.soft, fontWeight: '400' }]}>{r.round?.toFixed(1) ?? '–'}</Text>
                <Text style={[num, { color: tone }]}>{last(r)}</Text>
              </View>
            )
          })}
          {data.table.length === 0 ? (
            <Text style={[type.sans(15, '400', color.soft), { paddingVertical: 12 }]}>Nobody in yet</Text>
          ) : null}

          {games.length ? (
            <>
              <Text style={[type.sans(22, '500'), { marginBottom: 8, marginTop: 32 }]}>
                Week {data.round.id} matches
              </Text>
              {games.map((g) => {
                const homeIsYou = !!player && g.home.toLowerCase() === player.nickname.toLowerCase()
                const awayIsYou = !!player && g.away?.toLowerCase() === player.nickname.toLowerCase()
                return (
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
                    <Text
                      numberOfLines={1}
                      style={[type.sans(16, '500', homeIsYou ? color.volt : color.chalk), { flex: 1, minWidth: 0 }]}
                    >
                      {homeIsYou ? 'You' : g.home}
                    </Text>
                    <Text style={[type.sans(16, '500'), { fontVariant: ['tabular-nums'] }]}>
                      {g.home_points?.toFixed(1) ?? '–'} – {g.away_points?.toFixed(1) ?? '–'}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        type.sans(16, '500', awayIsYou ? color.volt : color.chalk),
                        { flex: 1, minWidth: 0, textAlign: 'right' },
                      ]}
                    >
                      {awayIsYou ? 'You' : g.away}
                    </Text>
                  </View>
                )
              })}
            </>
          ) : null}

          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 28, paddingTop: 16 }}>
            <Disclaimer />
          </View>
        </>
      ) : query.isError ? (
        <View style={{ gap: 16, marginTop: 16 }}>
          <Text accessibilityRole="alert" style={type.body}>
            {query.error.message}
          </Text>
          <Button kind="secondary" title="Try again" onPress={() => void query.refetch()} />
        </View>
      ) : (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 16 }]}>Loading the league</Text>
      )}
    </Screen>
  )
}
