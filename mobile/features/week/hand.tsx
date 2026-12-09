import { router } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'
import { CountUp, Press, Rise } from '@/components/motion'
import { Coin, MovePill, Spark } from '@/components/ui'
import { onSolana } from '@/features/lists/week-lists'
import { Slot } from '@/lib/api'
import { ordinal, usd } from '@/lib/format'
import { color, type } from '@/lib/theme'

// A squad is five picks, and here each one is a card: its logo first, then how it is doing. Before the deadline a card
// shows the last 7 days; once the week is scoring it shows the pick's place in its list and what that place is worth.

export type Card = {
  slot: Slot
  key: string
  name: string
  symbol: string
  image: string | null
  role?: 'captain' | 'vice'
  /** What the captain's points are multiplied by: 2, or 3 with the boost. */
  times?: number
  /** Before the deadline: the list it was picked from, its price and its last 7 days. */
  list?: string
  price?: number | null
  change7d?: number | null
  spark?: number[] | null
  /** Once the week is scoring: its place in its list (null with no price), the list's size, its points, its move, its week. */
  scoring?: {
    at: number | null
    size: number
    points: number
    moved: number | null
    path: number[] | null
    /** Rank change since the player's last check-in (positive means climbed). */
    shift?: number
    /** True when the Safety net boost lifted this pick to 5.5. */
    lifted?: boolean
  }
}

const WIDTH = 164

function PickCard({ c, round, order }: { c: Card; round: number; order: number }) {
  const s = c.scoring
  const under = s
    ? s.at != null
      ? `${ordinal(s.at)} of ${s.size}`
      : 'No price'
    : c.role === 'captain'
      ? 'Captain'
      : c.role === 'vice'
        ? 'Backup'
        : c.list
  return (
    <Rise order={order}>
      <Press
        accessibilityLabel={`${c.name}, ${under}`}
        accessibilityRole="button"
        onPress={() => router.navigate({ pathname: '/asset', params: { key: c.key, round } })}
        style={{ backgroundColor: color.pitch, borderRadius: 18, padding: 14, width: WIDTH }}
      >
        <View style={{ alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <Coin src={c.image} name={c.name} size={44} ring={c.role} solana={onSolana(c.slot)} />
            {c.role === 'captain' ? (
              <View
                style={{
                  backgroundColor: color.volt,
                  borderRadius: 6,
                  paddingHorizontal: 4,
                  position: 'absolute',
                  right: -8,
                  top: -6,
                }}
              >
                <Text style={[type.sans(12, '600', color.ink), { lineHeight: 18 }]}>×{c.times ?? 2}</Text>
              </View>
            ) : null}
          </View>
          <MovePill small value={s ? s.moved : c.change7d} />
        </View>
        <Text numberOfLines={1} style={[type.sans(16, '500'), { marginTop: 12 }]}>
          {c.name}
        </Text>
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
          <Text numberOfLines={1} style={[type.mono(13, '400', color.soft), { flexShrink: 1 }]}>
            ${c.symbol}
          </Text>
          <Text numberOfLines={1} style={type.small}>
            {under}
            {s?.shift ? (
              <Text style={type.mono(12, '500', s.shift > 0 ? color.up : color.down)}>
                {' '}
                {s.shift > 0 ? `↑${s.shift}` : `↓${Math.abs(s.shift)}`}
              </Text>
            ) : null}
          </Text>
        </View>
        {/* The chart takes its room only when there is one to draw. */}
        {(s ? s.path : c.spark) ? (
          <View style={{ marginTop: 12 }}>
            <Spark values={s ? s.path : c.spark} width={WIDTH - 28} height={36} order={order} />
          </View>
        ) : null}
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 4, marginTop: 12 }}>
          {s ? (
            <>
              <CountUp
                value={s.points}
                decimals={Number.isInteger(s.points) ? 0 : 1}
                order={order + 2}
                style={[type.display(26), { fontVariant: ['tabular-nums'] }]}
              />
              <Text style={type.small}>{s.lifted ? 'safety net' : s.points === 1 ? 'point' : 'points'}</Text>
            </>
          ) : (
            <Text style={type.mono(15)}>{usd(c.price)}</Text>
          )}
        </View>
      </Press>
    </Rise>
  )
}

/** The five, side by side: a row to swipe. The next card always shows at the edge and says there is more. */
export function Hand({
  cards,
  round,
}: {
  cards: Card[]
  /** The week the five belong to, so a tap opens the asset for that week. */ round: number
}) {
  return (
    <ScrollView
      horizontal
      decelerationRate="fast"
      showsHorizontalScrollIndicator={false}
      snapToInterval={WIDTH + 8}
      style={{ flexGrow: 0, marginHorizontal: -16 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
    >
      {cards.map((c, i) => (
        <PickCard key={c.slot} c={c} round={round} order={i} />
      ))}
    </ScrollView>
  )
}
