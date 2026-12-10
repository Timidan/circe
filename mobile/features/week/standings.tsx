import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Press } from '@/components/motion'
import { Screen } from '@/components/shell'
import { Button, Coin, Disclaimer, Segments } from '@/components/ui'
import { onSolana } from '@/features/lists/week-lists'
import { WeekMovers } from '@/features/week/movers'
import { StandingRow } from '@/features/week/table'
import { Timeline } from '@/features/week/timeline'
import { mine, WeekState, YourWeek } from '@/features/week/your-week'
import { RoundDetail, Slot, TableRow } from '@/lib/api'
import { move } from '@/lib/format'
import { useMe, useRace, useRound } from '@/lib/queries'
import { scoreRow } from '@/lib/scoring'
import { color, type } from '@/lib/theme'

/** Inline five-pick preview shown when a player taps a row in Standings or The favourites. */
function SquadPeek({
  week,
  row,
  myPicks,
  showDiff,
}: {
  week: RoundDetail
  row: Pick<TableRow, 'picks' | 'captain' | 'vice' | 'chip' | 'parts' | 'armband'>
  myPicks?: Partial<Record<Slot, string>>
  showDiff?: boolean
}) {
  const cards = scoreRow(week, row)
  if (!cards.length) return null
  return (
    <View style={{ flexDirection: 'row', gap: 4, paddingBottom: 14, paddingTop: 4 }}>
      {cards.map((c) => {
        const diff = showDiff && !!myPicks && myPicks[c.slot] !== c.asset.key
        return (
          <Press
            key={c.slot}
            accessibilityLabel={`${c.asset.name}, ${c.points} points`}
            accessibilityRole="button"
            onPress={() => router.navigate({ pathname: '/asset', params: { key: c.asset.key, round: week.round.id } })}
            style={{ alignItems: 'center', flex: 1, gap: 4, minHeight: 44, minWidth: 0 }}
          >
            <View>
              <Coin src={c.asset.image} name={c.asset.name} size={38} ring={c.role} solana={onSolana(c.slot)} />
              {c.role === 'captain' ? (
                <View
                  style={{
                    backgroundColor: color.volt,
                    borderRadius: 6,
                    paddingHorizontal: 3,
                    position: 'absolute',
                    right: -6,
                    top: -4,
                  }}
                >
                  <Text style={[type.sans(11, '600', color.ink), { lineHeight: 15 }]}>×{c.times}</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={type.mono(11, '500', diff ? color.volt : color.chalk)}>
              ${c.asset.symbol}
            </Text>
            <Text style={[type.sans(12, '400', color.soft), { fontVariant: ['tabular-nums'] }]}>
              {c.points.toFixed(1)}
            </Text>
          </Press>
        )
      })}
    </View>
  )
}

/**
 * One week, one tap down from the home screen's preview of its table: the week as your five (or the leader's), the
 * race and its steps on Solana, then every squad's place and points alongside all five live lists.
 */
export function StandingsScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const validId = Number.isInteger(id) && id > 0
  const round = useRound(validId ? id : undefined)
  const race = useRace(round.data ? id : undefined)
  const nickname = useMe().data?.player?.nickname
  const [section, setSection] = useState<'standings' | 'lists'>('standings')
  const [expanded, setExpanded] = useState<string | null>(null)
  const week = round.data
  const you = week ? mine(week.table, nickname) : -1
  const myRow = you >= 0 && week ? week.table[you] : undefined
  const benchmark = week?.benchmark
  const tieBreak = week?.tie_break

  return (
    <Screen
      stack
      onBack={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
      refreshing={round.isRefetching}
      onRefresh={() => void Promise.all([round.refetch(), race.refetch()])}
    >
      <Text style={[type.display(40), { marginBottom: 8, marginTop: 8 }]}>{validId ? `Week ${id}` : 'Week'}</Text>
      {week ? (
        <>
          {week.table[0]?.picks ? (
            <YourWeek week={week} race={race.data} nickname={nickname} />
          ) : (
            <WeekState round={week.round} />
          )}

          {week.assets.length > 0 ? (
            <View style={{ marginTop: 32 }}>
              <Segments
                label="Week view"
                tabs={[
                  { count: week.table.length, id: 'standings', label: 'Standings' },
                  { count: week.assets.length, id: 'lists', label: 'All 5 lists' },
                ]}
                chosen={section}
                onChoose={setSection}
              />
            </View>
          ) : (
            <Text style={[type.sans(22, '500'), { marginTop: 36 }]}>Standings</Text>
          )}

          {section === 'standings' || !week.assets.length ? (
            <>
              <View style={{ marginTop: 8 }}>
                {week.table.map((s, i) => {
                  const rowKey = s.squad_id ?? s.nickname
                  const canInspect = !!s.picks
                  const isOpen = expanded === rowKey
                  return (
                    <View key={rowKey}>
                      {canInspect ? (
                        <Pressable
                          accessibilityLabel={`${i === you ? 'You' : s.nickname}, ${s.total?.toFixed(1) ?? 'in'}`}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: isOpen }}
                          onPress={() => setExpanded(isOpen ? null : rowKey)}
                        >
                          <StandingRow row={s} you={i === you} first={i === 0} expandable expanded={isOpen} />
                        </Pressable>
                      ) : (
                        <StandingRow row={s} you={i === you} first={i === 0} />
                      )}
                      {isOpen && canInspect ? (
                        <>
                          <SquadPeek
                            week={week}
                            row={s}
                            myPicks={myRow?.picks}
                            showDiff={i !== you && !!myRow?.picks}
                          />
                          <Press
                            accessibilityRole="link"
                            depth={0.02}
                            onPress={() => router.navigate(`/player/${encodeURIComponent(s.nickname)}`)}
                            style={{
                              alignItems: 'center',
                              flexDirection: 'row',
                              gap: 4,
                              marginBottom: 8,
                              minHeight: 44,
                            }}
                          >
                            <Text style={type.sans(14, '500', color.volt)}>
                              {i === you ? 'Your record' : `${s.nickname}'s record`}
                            </Text>
                            <Icon name="right" size={14} tone={color.volt} />
                          </Press>
                        </>
                      ) : null}
                    </View>
                  )
                })}
                {benchmark ? (
                  <View>
                    <Pressable
                      accessibilityLabel={`${benchmark.name}, ${benchmark.total.toFixed(1)}`}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expanded === '__benchmark__' }}
                      onPress={() => setExpanded(expanded === '__benchmark__' ? null : '__benchmark__')}
                    >
                      <StandingRow
                        row={{ carried: false, nickname: benchmark.name, place: null, total: benchmark.total }}
                        you={false}
                        first={week.table.length === 0}
                        muted
                        expandable
                        expanded={expanded === '__benchmark__'}
                      />
                    </Pressable>
                    {expanded === '__benchmark__' ? (
                      <SquadPeek
                        week={week}
                        row={{ captain: benchmark.captain, picks: benchmark.picks }}
                        myPicks={myRow?.picks}
                        showDiff={!!myRow?.picks}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
              {week.table.length === 0 ? (
                <Text style={[type.sans(15, '400', color.soft), { paddingVertical: 12 }]}>Nobody in yet</Text>
              ) : null}
              {tieBreak?.actual != null ? (
                <Text style={[type.small, { marginTop: 12 }]}>
                  Tie-break: Bitcoin{' '}
                  <Text style={type.mono(13, '500', tieBreak.actual >= 0 ? color.up : color.down)}>
                    {move(tieBreak.actual)}
                  </Text>
                  {myRow?.guess != null ? ` · your guess ${move(myRow.guess)}` : ''}
                </Text>
              ) : null}
            </>
          ) : (
            <WeekMovers week={week} myPicks={myRow?.picks} myCaptain={myRow?.captain} myVice={myRow?.vice} />
          )}

          {/* The proof comes after the table it proves: the steps and their Solana transactions. */}
          {week.seal?.root ? (
            <View style={{ marginTop: 36 }}>
              <Text style={[type.sans(22, '500'), { marginBottom: 16 }]}>Step by step</Text>
              <Timeline week={week} />
            </View>
          ) : null}

          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 20, paddingTop: 16 }}>
            <Disclaimer />
          </View>
        </>
      ) : round.isError ? (
        <View style={{ gap: 16, marginTop: 16 }}>
          <Text accessibilityRole="alert" style={type.body}>
            {round.error.message}
          </Text>
          <Button kind="secondary" title="Try again" onPress={() => void round.refetch()} />
        </View>
      ) : (
        <Text style={type.sans(15, '400', color.soft)}>
          {!validId || round.isSuccess ? 'There is no such week.' : 'Loading the table'}
        </Text>
      )}
    </Screen>
  )
}
