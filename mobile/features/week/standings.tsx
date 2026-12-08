import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Screen } from '@/components/shell'
import { Disclaimer } from '@/components/ui'
import { StandingRow } from '@/features/week/table'
import { mine, WeekState, YourWeek } from '@/features/week/your-week'
import { useMe, useRace, useRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

/**
 * One week, one tap down from the home screen's preview of its table: the week as your five (or the leader's), the
 * race and its steps on Solana, then every squad's place and points.
 */
export function StandingsScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const round = useRound(id)
  const race = useRace(round.data ? id : undefined)
  const nickname = useMe().data?.player?.nickname
  const week = round.data
  const you = week ? mine(week.table, nickname) : -1
  return (
    <Screen stack refreshing={round.isRefetching} onRefresh={() => void Promise.all([round.refetch(), race.refetch()])}>
      <Pressable
        accessibilityLabel="Back"
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => router.back()}
        style={{ height: 44, justifyContent: 'center', marginLeft: -8, width: 44 }}
      >
        <Icon name="left" size={24} />
      </Pressable>
      <Text style={[type.display(40), { marginBottom: 8, marginTop: 8 }]}>Week {id}</Text>
      {week ? (
        <>
          {week.table[0]?.picks ? (
            <YourWeek week={week} race={race.data} nickname={nickname} />
          ) : (
            <WeekState round={week.round} />
          )}
          <Text style={[type.sans(22, '500'), { marginTop: 36 }]}>Standings</Text>
          <View style={{ marginTop: 8 }}>
            {week.table.map((s, i) => (
              <StandingRow key={s.squad_id ?? s.nickname} row={s} you={i === you} first={i === 0} />
            ))}
          </View>
          {week.table.length === 0 ? <Text style={type.sans(15, '400', color.soft)}>Nobody in yet</Text> : null}
          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 8, paddingTop: 16 }}>
            <Disclaimer />
          </View>
        </>
      ) : (
        <Text style={type.sans(15, '400', color.soft)}>
          {round.isError ? round.error.message : round.isSuccess ? 'There is no such week.' : 'Loading the table'}
        </Text>
      )}
    </Screen>
  )
}
