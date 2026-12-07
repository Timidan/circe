import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { Screen } from '@/components/shell'
import { Button, Countdown, Disclaimer } from '@/components/ui'
import { WeekLists } from '@/features/lists/week-lists'
import { Hand } from '@/features/week/hand'
import { enteredCards, YourWeek } from '@/features/week/your-week'
import { useOpenRound, useRace, useRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

/**
 * The first screen, in the order you act: the week in play (your points, your five, the race, its steps on Solana),
 * then the week taking picks (its clock, your five or the way to pick them), then that week's lists with live prices.
 */
export function HomeScreen() {
  const open = useOpenRound()
  const week = open.data
  // The week in play is the one before the week taking picks.
  const playingId = week ? week.round.id - 1 : undefined
  const playing = useRound(playingId)
  const race = useRace(playing.data ? playingId : undefined)
  const squad = week?.me?.squad
  // Both weeks are read before anything is drawn, so the week in play never arrives late and pushes the page down.
  const settled = !playingId || playingId < 1 || playing.isFetched
  const refetch = () => void Promise.all([open.refetch(), playing.refetch(), race.refetch()])

  return (
    <Screen
      refreshing={open.isRefetching || playing.isRefetching}
      onRefresh={refetch}
      foot={
        week && settled && !squad && week.round.lists_ready ? (
          <Button title="Pick your five" onPress={() => router.navigate('/pick')} />
        ) : undefined
      }
    >
      {week && settled ? (
        <>
          {playing.data?.table[0]?.picks ? (
            <View style={{ marginBottom: 40, marginTop: 12 }}>
              <YourWeek week={playing.data} race={race.data} nickname={week.me?.player.nickname} />
            </View>
          ) : null}

          <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <Text style={type.sans(16, '500')}>Week {week.round.id}</Text>
            <Text style={type.sans(16, '400', color.soft)}>Picks close in</Text>
            <Countdown until={week.round.deadline} style={type.mono(16)} />
          </View>
          {squad ? (
            <View style={{ marginTop: 16 }}>
              <Hand cards={enteredCards(week.lists, squad)} round={week.round.id} />
              <Text style={[type.sans(14, '400', color.soft), { marginTop: 12 }]}>
                {squad.carried ? 'Kept from last week. ' : ''}Hidden until the deadline.
                {squad.chip ? ` Boost: ${squad.chip === 'triple' ? 'Captain ×3' : 'Safety net'}.` : ''}
              </Text>
              <Button
                kind="secondary"
                title="Change your five"
                onPress={() => router.navigate('/pick')}
                style={{ marginTop: 16 }}
              />
            </View>
          ) : (
            <>
              <Text style={[type.display(38), { marginTop: 16 }]}>
                Pick five from coins, stocks, gold. <Text style={{ color: color.volt }}>Beat your friends.</Text>
              </Text>
              <Text style={[type.sans(17, '400', color.soft), { marginTop: 14 }]}>
                A free weekly game. No wallet needed.
              </Text>
            </>
          )}

          <Text style={[type.sans(22, '500'), { marginBottom: 12, marginTop: 36 }]}>
            Week {week.round.id} pick lists
          </Text>
          <WeekLists
            lists={week.lists}
            onOpen={(a) => router.navigate({ pathname: '/asset', params: { key: a.key, round: week.round.id } })}
          />
          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 8, paddingTop: 16 }}>
            <Disclaimer />
          </View>
        </>
      ) : open.isError ? (
        <View style={{ gap: 16, marginTop: 32 }}>
          <Text style={type.body}>{open.error.message}</Text>
          <Button kind="secondary" title="Try again" onPress={refetch} />
        </View>
      ) : (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 32 }]}>Loading this week&apos;s lists</Text>
      )}
    </Screen>
  )
}
