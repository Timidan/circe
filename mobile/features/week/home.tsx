import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { Screen } from '@/components/shell'
import { Button, Countdown, Disclaimer } from '@/components/ui'
import { WeekLists } from '@/features/lists/week-lists'
import { useOpenRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

/** The first screen: the week that is taking picks, when it closes, and its five lists with live prices. */
export function HomeScreen() {
  const round = useOpenRound()
  const week = round.data
  return (
    <Screen
      refreshing={round.isRefetching}
      onRefresh={() => void round.refetch()}
      foot={
        week ? (
          <Button title={week.me?.squad ? 'Change your five' : 'Pick your five'} onPress={() => router.navigate('/pick')} />
        ) : undefined
      }
    >
      {week ? (
        <>
          <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <Text style={type.sans(16, '500')}>Week {week.round.id}</Text>
            <Text style={type.sans(16, '400', color.soft)}>Picks close in</Text>
            <Countdown until={week.round.deadline} style={type.mono(16)} />
          </View>
          <Text style={[type.display(38), { marginTop: 16 }]}>
            Pick five from coins, stocks, gold. <Text style={{ color: color.volt }}>Beat your friends.</Text>
          </Text>
          <Text style={[type.sans(17, '400', color.soft), { marginTop: 14 }]}>A free weekly game. No wallet needed.</Text>
          <Text style={[type.sans(22, '500'), { marginBottom: 12, marginTop: 36 }]}>Week {week.round.id} pick lists</Text>
          <WeekLists lists={week.lists} />
          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 8, paddingTop: 16 }}>
            <Disclaimer />
          </View>
        </>
      ) : round.isError ? (
        <View style={{ gap: 16, marginTop: 32 }}>
          <Text style={type.body}>{round.error.message}</Text>
          <Button kind="secondary" title="Try again" onPress={() => void round.refetch()} />
        </View>
      ) : (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 32 }]}>Loading this week&apos;s lists</Text>
      )}
    </Screen>
  )
}
