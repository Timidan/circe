import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Screen } from '@/components/shell'
import { Disclaimer } from '@/components/ui'
import { mine, WeekState } from '@/features/week/your-week'
import { useMe, useRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

/** One week's full table: every squad's place and points, yours in violet. */
export function StandingsScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const round = useRound(id)
  const nickname = useMe().data?.player?.nickname
  const week = round.data
  const you = week ? mine(week.table, nickname) : -1
  return (
    <Screen stack refreshing={round.isRefetching} onRefresh={() => void round.refetch()}>
      <Pressable
        accessibilityLabel="Back"
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => router.back()}
        style={{ height: 44, justifyContent: 'center', marginLeft: -8, width: 44 }}
      >
        <Icon name="left" size={24} />
      </Pressable>
      <Text style={[type.display(40), { marginBottom: 8, marginTop: 8 }]}>Standings</Text>
      {week ? (
        <>
          <WeekState round={week.round} />
          <View style={{ marginTop: 16 }}>
            {week.table.map((s, i) => (
              <View
                key={s.squad_id ?? s.nickname}
                style={{
                  alignItems: 'center',
                  borderTopColor: color.line,
                  borderTopWidth: 1,
                  flexDirection: 'row',
                  gap: 8,
                  minHeight: 56,
                }}
              >
                <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'], width: 28 }]}>
                  {s.place ?? ''}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[type.sans(16, '500', i === you ? color.volt : color.chalk), { flex: 1 }]}
                >
                  {i === you ? 'You' : s.nickname}
                </Text>
                <Text
                  style={[
                    type.sans(17, '500', i === you ? color.volt : color.chalk),
                    { fontVariant: ['tabular-nums'] },
                  ]}
                >
                  {s.total == null ? 'In' : s.total.toFixed(1)}
                </Text>
              </View>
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
