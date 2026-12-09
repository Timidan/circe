import { Linking, Pressable, Share, Text, View } from 'react-native'
import { Icon, SolanaMark } from '@/components/icons'
import { CountUp } from '@/components/motion'
import { Button, Countdown } from '@/components/ui'
import { Card, Hand } from '@/features/week/hand'
import { Race } from '@/features/week/race'
import { Timeline } from '@/features/week/timeline'
import { API, explorerUrl, Race as RaceData, RoundDetail, RoundView, Slot, TableRow } from '@/lib/api'
import { move, ordinal, short } from '@/lib/format'
import { scoreRow } from '@/lib/scoring'
import { color, type } from '@/lib/theme'
import { useVisitDelta } from '@/lib/visit'

/** The week's state as a word, in violet while it is being played. The week's own screen names the week above it. */
export function WeekState({ round }: { round: RoundView }) {
  return (
    <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
 * The week in play, or just finished: points and place, the five as cards, the week as a race, and its steps on
 * Solana. It is your own week when you have a squad in it; otherwise the leader's, under their name, so a visitor's
 * first screen is a whole week being played and not an empty one.
 */
export function YourWeek({
  week,
  race,
  nickname,
}: {
  week: RoundDetail
  race: RaceData | null | undefined
  nickname: string | undefined
}) {
  const { round, table, seal } = week
  const own = mine(table, nickname)
  const i = own >= 0 ? own : 0
  const row = table[i]
  const yours = own >= 0
  const scored = row?.picks ? scoreRow(week, row) : []
  const ranks: Partial<Record<Slot, number>> = {}
  for (const c of scored) if (c.at != null) ranks[c.slot] = c.at

  const delta = useVisitDelta(
    round.id,
    yours && round.status === 'live' && row?.total != null,
    row?.total ?? null,
    i + 1,
    ranks,
  )

  // Picks and points leave the server only after the deadline.
  if (!row || row.total == null || !row.picks) return null

  const cards: Card[] = scored.map((c) => ({
    image: c.asset.image,
    key: c.asset.key,
    name: c.asset.name,
    role: c.role,
    scoring: {
      at: c.at,
      lifted: c.lifted,
      moved: c.moved,
      path: null,
      points: c.points,
      shift: delta?.rankShifts[c.slot],
      size: c.size,
    },
    slot: c.slot,
    symbol: c.asset.symbol,
    times: c.times,
  }))
  const moves = cards.flatMap((c) => (c.scoring?.moved == null ? [] : [c.scoring.moved]))
  const average = moves.length ? moves.reduce((s, m) => s + m, 0) / moves.length : null
  // Who you are chasing: the squad above, or the one below when you lead.
  const other = i > 0 ? table[i - 1] : table[1]
  const gap = other?.total == null ? null : Math.abs(other.total - row.total).toFixed(1)
  const chase =
    !other || gap == null
      ? null
      : gap === '0.0'
        ? `Level with ${other.nickname}`
        : i > 0
          ? `${gap} points behind ${other.nickname}`
          : `${gap} points ahead of ${other.nickname}`
  const shareUrl = row.squad_id ? `${API}/s/${row.squad_id}` : API
  const shareVerb = round.status === 'final' ? 'I finished' : "I'm"

  return (
    <View>
      <WeekState round={round} />
      <Text style={[type.sans(15, '400', color.soft), { marginTop: 12 }]}>
        {yours ? 'You' : row.nickname} · {ordinal(i + 1)} of {table.length}
      </Text>
      <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 }}>
        <CountUp value={row.total} style={[type.display(44), { fontVariant: ['tabular-nums'] }]} />
        <Text style={type.display(44)}>points</Text>
      </View>
      {average != null ? (
        <Text style={[type.sans(15, '400', color.soft), { marginTop: 4 }]}>
          <Text style={type.mono(15, '500', average > 0.005 ? color.up : average < -0.005 ? color.down : color.soft)}>
            {move(average)}
          </Text>{' '}
          average move
        </Text>
      ) : null}
      {delta?.summary ? (
        <Text style={[type.sans(14, '500', delta.pointsDiff >= 0 ? color.up : color.down), { marginTop: 6 }]}>
          {delta.summary}
        </Text>
      ) : null}
      {yours && chase ? <Text style={[type.sans(15, '500'), { marginTop: 12 }]}>{chase}</Text> : null}
      {yours ? (
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
          <Button
            kind="secondary"
            icon={<Icon name="share" size={20} />}
            title="Share"
            style={{ flex: 1 }}
            onPress={() =>
              void Share.share({
                message: `${shareVerb} ${ordinal(i + 1)} of ${table.length} in week ${round.id} on circe. Think you can call the week better? ${shareUrl}`,
              })
            }
          />
        </View>
      ) : null}

      <View style={{ marginTop: 24 }}>
        <Hand cards={cards} round={round.id} />
        {/* The five were fixed at the deadline: the transaction that fixed them, one tap away. */}
        {seal?.transaction ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(explorerUrl(seal.transaction!, seal.rpc))}
            style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 44 }}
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
