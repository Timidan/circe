import { router } from 'expo-router'
import { Linking, Pressable, Share, Text, View } from 'react-native'
import { Icon, SolanaMark } from '@/components/icons'
import { Button, Countdown } from '@/components/ui'
import { SLOT_SHORT } from '@/features/lists/week-lists'
import { Card, Hand } from '@/features/week/hand'
import { Race } from '@/features/week/race'
import { Timeline } from '@/features/week/timeline'
import { API, explorerUrl, List, OwnSquad, Race as RaceData, RoundDetail, RoundView, Slot, TableRow } from '@/lib/api'
import { move, ordinal, short } from '@/lib/format'
import { color, type } from '@/lib/theme'

const SLOTS: Slot[] = ['blue', 'sol', 'new', 'stock', 'gold']

/** The week's state as a word, in violet while it is being played. */
export function WeekState({ round }: { round: RoundView }) {
  return (
    <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Text style={type.sans(15, '500')}>Week {round.id}</Text>
      {round.status === 'live' ? (
        <>
          <Text style={type.sans(15, '500', color.volt)}>Live</Text>
          <Text style={type.sans(15, '400', color.soft)}>Scoring ends in</Text>
          <Countdown until={round.ends_at} style={type.mono(15, '400', color.soft)} />
        </>
      ) : (
        <Text style={type.sans(15, '400', color.soft)}>{round.status === 'final' ? 'Final' : 'Open for picks'}</Text>
      )}
    </View>
  )
}

/** Which row of a table is this phone's player: the one the server marks, or the one with their nickname. */
export const mine = (table: TableRow[], nickname: string | undefined) =>
  table.findIndex((r) => r.you || (!!nickname && r.nickname.toLowerCase() === nickname.toLowerCase()))

/**
 * A scoring week's five as cards: each pick's place in its list and what it is worth.
 * ponytail: a card shows its list points times the armband (×2, ×3 with the boost). The safety net and a backup
 * taking over from a captain with no price are not shown per card; the total above is the server's and counts both.
 * Use the server's own parts when it sends them (SERVER-NEEDS.md, 2).
 */
function scoringCards(week: RoundDetail, row: TableRow): Card[] {
  return SLOTS.flatMap((slot) => {
    const a = week.assets.find((x) => x.slot === slot && x.key === row.picks?.[slot])
    if (!a) return []
    const inList = week.assets.filter((x) => x.slot === slot && x.points != null).map((x) => x.points!)
    const captain = row.captain === slot
    const times = captain ? (row.chip === 'triple' ? 3 : 2) : 1
    return [
      {
        image: a.image,
        key: a.key,
        name: a.name,
        role: captain ? ('captain' as const) : row.vice === slot ? ('vice' as const) : undefined,
        scoring: {
          at: a.points == null ? null : 1 + inList.filter((p) => p > a.points!).length,
          moved: a.change == null ? null : a.change * 100,
          path: null,
          // A pick with no price earns the halfway mark.
          points: Math.round((a.points ?? 5.5) * times * 10) / 10,
          size: inList.length,
        },
        slot,
        symbol: a.symbol,
        times,
      },
    ]
  })
}

/** The five you entered for a week that has not started: each pick's list, price and last 7 days. */
export function enteredCards(lists: List[], squad: OwnSquad): Card[] {
  return lists.flatMap((l) => {
    const a = l.assets.find((x) => x.key === squad.picks[l.slot])
    if (!a) return []
    return [
      {
        change7d: a.change_7d,
        image: a.image,
        key: a.key,
        list: SLOT_SHORT[l.slot],
        name: a.name,
        price: a.price,
        role: squad.captain === l.slot ? ('captain' as const) : squad.vice === l.slot ? ('vice' as const) : undefined,
        slot: l.slot,
        spark: a.spark,
        symbol: a.symbol,
        times: squad.chip === 'triple' ? 3 : 2,
      },
    ]
  })
}

/** The week's top five and the way to the full table, for someone with no squad in it. */
function TopFive({ week }: { week: RoundDetail }) {
  return (
    <View>
      <WeekState round={week.round} />
      <View style={{ marginTop: 8 }}>
        {week.table.slice(0, 5).map((s, i) => (
          <View
            key={s.squad_id ?? s.nickname}
            style={{ alignItems: 'center', borderTopColor: color.line, borderTopWidth: i ? 1 : 0, flexDirection: 'row', gap: 8, minHeight: 56 }}
          >
            <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'], width: 28 }]}>{i + 1}</Text>
            <Text numberOfLines={1} style={[type.sans(16, '500'), { flex: 1 }]}>
              {s.nickname}
            </Text>
            <Text style={[type.sans(17, '500'), { fontVariant: ['tabular-nums'] }]}>{s.total?.toFixed(1)}</Text>
          </View>
        ))}
      </View>
      <Button kind="secondary" title={`Week ${week.round.id} standings`} onPress={() => router.navigate(`/week/${week.round.id}`)} style={{ marginTop: 16 }} />
    </View>
  )
}

/** The week in play, or just finished: your points and place, your five as cards, the week as a race, and its steps on Solana. */
export function YourWeek({ week, race, nickname }: { week: RoundDetail; race: RaceData | null | undefined; nickname: string | undefined }) {
  const { round, table, seal } = week
  if (!table.length) return null
  const i = mine(table, nickname)
  const row = table[i]
  if (!row || row.total == null || !row.picks) return <TopFive week={week} />

  const cards = scoringCards(week, row)
  const moves = cards.flatMap((c) => (c.scoring?.moved == null ? [] : [c.scoring.moved]))
  const average = moves.length ? moves.reduce((s, m) => s + m, 0) / moves.length : null
  // Who you are chasing: the squad above, or the one below when you lead.
  const other = i > 0 ? table[i - 1] : table[1]
  const gap = other?.total == null ? null : Math.abs(other.total - row.total).toFixed(1)
  const chase = !other || gap == null ? null : gap === '0.0' ? `Level with ${other.nickname}` : i > 0 ? `${gap} points behind ${other.nickname}` : `${gap} points ahead of ${other.nickname}`

  return (
    <View>
      <WeekState round={round} />
      <Text style={[type.sans(15, '400', color.soft), { marginTop: 12 }]}>
        You · {ordinal(i + 1)} of {table.length}
      </Text>
      <Text style={[type.display(46), { fontVariant: ['tabular-nums'], marginTop: 2 }]}>{row.total.toFixed(1)} points</Text>
      {average != null ? (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 4 }]}>
          <Text style={type.mono(15, '500', average > 0.005 ? color.up : average < -0.005 ? color.down : color.soft)}>{move(average)}</Text> average move
        </Text>
      ) : null}
      {chase ? <Text style={[type.sans(15, '500'), { marginTop: 12 }]}>{chase}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
        <Button
          kind="secondary"
          icon={<Icon name="share" size={20} />}
          title="Share"
          style={{ flex: 1 }}
          onPress={() =>
            void Share.share({
              message: `I'm ${ordinal(i + 1)} of ${table.length} in week ${round.id} on circe. Think you can call the week better? ${API}/s/${row.squad_id}`,
            })
          }
        />
        <Button kind="secondary" title="Full table" style={{ flex: 1 }} onPress={() => router.navigate(`/week/${round.id}`)} />
      </View>

      <View style={{ marginTop: 24 }}>
        <Hand cards={cards} round={round.id} />
        {/* The five were fixed at the deadline: the transaction that fixed them, one tap away. */}
        {seal?.transaction ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(explorerUrl(seal.transaction!, seal.rpc))}
            style={{ alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 44 }}
          >
            <SolanaMark size={14} />
            <Text style={type.small}>Sealed at the deadline</Text>
            <Text style={type.mono(13, '400', color.soft)}>{short(seal.transaction, 6, 4)}</Text>
            <Icon name="external" size={15} tone={color.soft} />
          </Pressable>
        ) : null}
      </View>

      {race ? (
        <View style={{ marginTop: 28 }}>
          <Race round={round} race={race} />
        </View>
      ) : null}

      {seal?.root ? (
        <View style={{ marginTop: 32 }}>
          <Text style={[type.sans(22, '500'), { marginBottom: 16 }]}>Week {round.id}, step by step</Text>
          <Timeline week={week} />
        </View>
      ) : null}
    </View>
  )
}
