import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Press, Rise } from '@/components/motion'
import { Screen } from '@/components/shell'
import { Button, Coin, Countdown, Disclaimer } from '@/components/ui'
import { onSolana } from '@/features/lists/week-lists'
import { StandingRow } from '@/features/week/table'
import { mine } from '@/features/week/your-week'
import { OpenRound, RoundDetail } from '@/lib/api'
import { useOpenRound, useRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

// The first screen holds three things, in this order: what circe is, the week you can act on, and a look at the
// week being played. Everything else is one tap down: the lists in Pick, a week's cards, race and seals on its own
// screen. The order follows how open-source wallet apps build their home (Uniswap, Rainbow, MetaMask, Backpack):
// your status and next action first, then a short preview of a list with the whole list one level down.

/** What circe is, in one line a stranger can act on. */
function WhatItIs() {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={type.display(34)}>
        Pick five. <Text style={{ color: color.volt }}>Beat your friends.</Text>
      </Text>
      <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22, marginTop: 8 }]}>
        One pick from each of five lists of coins, stocks and gold. The best move in each list scores most. Free.
      </Text>
    </View>
  )
}

/** The week taking picks: its clock, and your five or the way to pick them. */
function ThisRound({ week }: { week: OpenRound }) {
  const squad = week.me?.squad
  const picks = squad
    ? week.lists.flatMap((l) => {
        const a = l.assets.find((x) => x.key === squad.picks[l.slot])
        return a ? [{ a, slot: l.slot }] : []
      })
    : []
  const statusNotes = squad
    ? [
        ...(squad.carried ? ['Kept from last week'] : []),
        ...(squad.chip === 'shield' ? ['Safety net on'] : []),
        'Everyone sees them when picks close',
      ].join(' · ')
    : ''
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 16, marginTop: 24, padding: 20 }}>
      <View
        style={{
          alignItems: 'baseline',
          columnGap: 12,
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          rowGap: 4,
        }}
      >
        <Text style={type.sans(16, '500')}>Week {week.round.id}</Text>
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 6 }}>
          <Text style={type.sans(15, '400', color.soft)}>Picks close in</Text>
          <Countdown until={week.round.deadline} style={type.mono(15)} />
        </View>
      </View>
      {squad ? (
        <>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {picks.map(({ a, slot }) => {
              const role = squad.captain === slot ? 'captain' : squad.vice === slot ? 'vice' : undefined
              return (
                <Press
                  key={slot}
                  accessibilityLabel={`${a.name}${role === 'captain' ? ', captain' : role === 'vice' ? ', backup' : ''}`}
                  accessibilityRole="button"
                  onPress={() => router.navigate({ pathname: '/asset', params: { key: a.key, round: week.round.id } })}
                  style={{ alignItems: 'center', flex: 1, gap: 6, minHeight: 44, minWidth: 0 }}
                >
                  <View>
                    <Coin src={a.image} name={a.name} size={44} ring={role} solana={onSolana(slot)} />
                    {role === 'captain' ? (
                      <View
                        style={{
                          backgroundColor: color.volt,
                          borderRadius: 6,
                          paddingHorizontal: 4,
                          position: 'absolute',
                          right: -6,
                          top: -4,
                        }}
                      >
                        <Text style={[type.sans(12, '600', color.ink), { lineHeight: 16 }]}>
                          {squad.chip === 'triple' ? '×3' : '×2'}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={type.mono(11, '500')}>
                    ${a.symbol}
                  </Text>
                </Press>
              )
            })}
          </View>
          <Text style={[type.sans(14, '400', color.soft), { lineHeight: 20 }]}>
            <Text style={{ color: color.chalk }}>You&apos;re in, on the public table.</Text> {statusNotes}
          </Text>
          <Button kind="secondary" title="Change your five" onPress={() => router.navigate('/pick')} />
        </>
      ) : week.round.lists_ready ? (
        <Button title="Pick your five to join" onPress={() => router.navigate('/pick')} />
      ) : (
        <Text style={type.sans(15, '400', color.soft)}>Lists being prepared. Check back soon.</Text>
      )}
    </View>
  )
}

/**
 * The week being played, as a short table: the top three, then your own row if you are further down, and the way to
 * the whole week. Your row is kept in sight, as wallet apps keep your own rank apart from the list.
 */
function TablePeek({ week, nickname }: { week: RoundDetail; nickname: string | undefined }) {
  const { round, table } = week
  const you = mine(table, nickname)
  const top = table.slice(0, 3)
  const open = () => router.navigate(`/week/${round.id}`)
  // With everyone already on screen the heading above is the only way in it needs.
  const more = table.length > top.length + (you >= 3 ? 1 : 0)
  return (
    <View style={{ marginTop: 32 }}>
      {/* The heading is the link, as in the wallet apps' list previews. */}
      <Press
        accessibilityLabel={`Week ${round.id} table`}
        accessibilityRole="button"
        depth={0.02}
        onPress={open}
        style={{ alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 44 }}
      >
        <Text style={type.sans(22, '500')}>Week {round.id}</Text>
        <Text style={type.sans(16, '500', round.status === 'live' ? color.volt : color.soft)}>
          {round.status === 'live' ? 'Live' : 'Final'}
        </Text>
        {/* No clock here: a live week ends the moment the next week's picks close, which the card above counts down. */}
        <View style={{ flex: 1 }} />
        <Icon name="right" size={20} tone={color.soft} />
      </Press>
      <Pressable accessibilityRole="button" onPress={open} style={{ marginTop: 4 }}>
        {top.map((row, i) => (
          <StandingRow key={row.squad_id ?? row.nickname} row={row} you={i === you} first={i === 0} />
        ))}
        {you === 3 ? <StandingRow row={table[you]} you /> : null}
        {you > 3 ? (
          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 8 }}>
            <StandingRow row={table[you]} you first />
          </View>
        ) : null}
      </Pressable>
      {more ? (
        <Press
          accessibilityRole="link"
          depth={0.02}
          onPress={open}
          style={{ alignItems: 'center', flexDirection: 'row', gap: 4, minHeight: 44 }}
        >
          <Text style={type.sans(15, '500', color.volt)}>See all {table.length} players</Text>
          <Icon name="right" size={16} tone={color.volt} />
        </Press>
      ) : null}
    </View>
  )
}

export function HomeScreen() {
  const open = useOpenRound()
  const week = open.data
  // The week being played is the one before the week taking picks.
  const playingId = week ? week.round.id - 1 : undefined
  const playing = useRound(playingId)
  // Both weeks are read before anything is drawn, so the table never arrives late and pushes the page down.
  const settled = !playingId || playingId < 1 || playing.isFetched
  const refetch = () => void Promise.all([open.refetch(), playing.refetch()])

  return (
    <Screen refreshing={open.isRefetching || playing.isRefetching} onRefresh={refetch}>
      {week && settled ? (
        <>
          <Rise>
            <WhatItIs />
          </Rise>
          <Rise order={1}>
            <ThisRound week={week} />
          </Rise>
          {playing.data?.table.length ? (
            <Rise order={2}>
              <TablePeek week={playing.data} nickname={week.me?.player.nickname} />
            </Rise>
          ) : playing.isError ? (
            <View style={{ gap: 12, marginTop: 32 }}>
              <Text accessibilityRole="alert" style={type.sans(15, '400', color.soft)}>
                {playing.error.message}
              </Text>
              <Button kind="secondary" title="Try again" onPress={() => void playing.refetch()} />
            </View>
          ) : null}
          <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginTop: 28, paddingTop: 16 }}>
            <Disclaimer />
          </View>
        </>
      ) : open.isError ? (
        <View style={{ gap: 16, marginTop: 32 }}>
          <Text accessibilityRole="alert" style={type.body}>
            {open.error.message}
          </Text>
          <Button kind="secondary" title="Try again" onPress={refetch} />
        </View>
      ) : (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 32 }]}>Loading this week</Text>
      )}
    </Screen>
  )
}
