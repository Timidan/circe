import { router, useLocalSearchParams } from 'expo-router'
import { Linking, Pressable, Share, Text, View } from 'react-native'
import { Icon, SolanaMark } from '@/components/icons'
import { Rise } from '@/components/motion'
import { Screen } from '@/components/shell'
import { Button, Coin, Disclaimer } from '@/components/ui'
import { onSolana } from '@/features/lists/week-lists'
import { API, explorerUrl } from '@/lib/api'
import { ordinal } from '@/lib/format'
import { useRecord } from '@/lib/queries'
import { color, type } from '@/lib/theme'

/**
 * A player's record: every week they entered once it locked, how it finished, and the Solana transaction that sealed
 * it, plus their trophies. The same record as circe.timidan.xyz/p/<name>, which is what Share sends.
 */
export function RecordScreen() {
  const nickname = useLocalSearchParams<{ nickname: string }>().nickname
  const query = useRecord(nickname)
  const r = query.data
  const s = r?.summary
  const link = `${API}/p/${encodeURIComponent(nickname ?? '')}`

  return (
    <Screen
      stack
      onBack={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <Text numberOfLines={1} style={[type.display(40), { marginTop: 8 }]}>
        {nickname}
      </Text>
      {r && s ? (
        <>
          <Text style={[type.sans(16, '400', color.soft), { lineHeight: 23, marginTop: 8 }]}>
            {s.weeks === 0
              ? 'No finished or live weeks yet.'
              : `${s.weeks} ${s.weeks === 1 ? 'week' : 'weeks'} played, best ${ordinal(s.best!)}${s.wins ? `, ${s.wins} ${s.wins === 1 ? 'win' : 'wins'}` : ''}${s.top3 ? `, ${s.top3} in the top three` : ''}, ${s.points} points in all.`}
          </Text>
          <View style={{ marginTop: 20 }}>
            <Button
              kind="secondary"
              icon={<Icon name="share" size={20} />}
              title="Share this record"
              onPress={() => void Share.share({ message: `${r.nickname}'s calls on circe, sealed on Solana: ${link}` })}
            />
          </View>

          {r.trophies.length ? (
            <Rise>
              <Text style={[type.sans(22, '500'), { marginTop: 32 }]}>Trophies</Text>
              {r.trophies.map((t) => (
                <View
                  key={`${t.round_id}-${t.league_id}-${t.kind}`}
                  style={{
                    alignItems: 'center',
                    borderTopColor: color.line,
                    borderTopWidth: 1,
                    flexDirection: 'row',
                    gap: 12,
                    minHeight: 56,
                    paddingVertical: 10,
                  }}
                >
                  <Icon name="leagues" size={20} tone={color.volt} />
                  <Text style={[type.sans(15, '500'), { flex: 1 }]}>
                    {t.kind === 'season' ? 'Season' : `Week ${t.round_id}`} winner
                    <Text style={type.sans(15, '400', color.soft)}>, {t.league ?? 'all of circe'}</Text>
                  </Text>
                  <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'] }]}>
                    {t.points.toFixed(1)}
                  </Text>
                  {t.mint ? (
                    <Pressable
                      accessibilityLabel="Minted on Solana"
                      accessibilityRole="link"
                      hitSlop={10}
                      onPress={() => void Linking.openURL(explorerUrl(t.mint!, r.rpc).replace('/tx/', '/address/'))}
                    >
                      <SolanaMark size={16} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </Rise>
          ) : null}

          <Rise order={1}>
            <Text style={[type.sans(22, '500'), { marginTop: 32 }]}>Weeks</Text>
            {r.weeks.map((w) => {
              const tx = w.results_tx ?? w.seal_tx
              return (
                <View
                  key={w.round}
                  style={{ borderTopColor: color.line, borderTopWidth: 1, gap: 8, paddingVertical: 12 }}
                >
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.navigate(`/week/${w.round}`)}
                    style={{ alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 44 }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={type.sans(16, '500')}>
                        Week {w.round}{' '}
                        <Text style={type.sans(15, '400', color.soft)}>
                          {ordinal(w.place)} of {w.of}
                          {w.status === 'live' ? ', live' : ''}
                        </Text>
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row' }}>
                      {w.picks.map((p, i) => (
                        <View key={p.slot} style={{ marginLeft: i ? -6 : 0 }}>
                          <Coin
                            src={p.image}
                            name={p.name}
                            size={26}
                            ring={w.captain === p.slot ? 'captain' : undefined}
                            solana={onSolana(p.slot)}
                          />
                        </View>
                      ))}
                    </View>
                    <Text
                      style={[
                        type.sans(16, '500'),
                        { fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'right' },
                      ]}
                    >
                      {w.total == null ? 'In' : w.total.toFixed(1)}
                    </Text>
                  </Pressable>
                  {tx ? (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => void Linking.openURL(explorerUrl(tx, r.rpc))}
                      style={{ alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 32 }}
                    >
                      <SolanaMark size={13} />
                      <Text style={type.small}>
                        {w.results_tx ? 'Result sealed on Solana' : 'Entry sealed on Solana'}
                      </Text>
                      <Icon name="external" size={14} tone={color.soft} />
                    </Pressable>
                  ) : null}
                </View>
              )
            })}
          </Rise>
          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 20, paddingTop: 16 }}>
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
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 16 }]}>
          {query.isSuccess ? 'This record is not on this server yet.' : 'Loading the record'}
        </Text>
      )}
    </Screen>
  )
}
