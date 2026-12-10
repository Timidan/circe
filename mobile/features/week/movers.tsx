import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Coin, MovePill, Segments } from '@/components/ui'
import { onSolana, SLOT_SHORT } from '@/features/lists/week-lists'
import { RoundDetail, Slot } from '@/lib/api'
import { useTrending } from '@/lib/queries'
import { SLOTS } from '@/lib/scoring'
import { color, type } from '@/lib/theme'

/**
 * All five lists of a live or final week, ranked by Coingecko price move since the deadline. Lets a player check
 * where their pick stands in its list every day and see what the field owns.
 */
export function WeekMovers({
  week,
  myPicks,
  myCaptain,
  myVice,
}: {
  week: RoundDetail
  myPicks?: Partial<Record<Slot, string>>
  myCaptain?: Slot
  myVice?: Slot | null
}) {
  const activeSlots = SLOTS.filter((slot) => week.assets.some((a) => a.slot === slot))
  const [slot, setSlot] = useState<Slot>(activeSlots[0] ?? 'blue')
  const [span, setSpan] = useState<'week' | 'day'>('week')
  const trend = useTrending().data
  const chosen = activeSlots.includes(slot) ? slot : (activeSlots[0] ?? 'blue')
  // Today is offered once the server has a day of prices for this week.
  const hasDay = week.assets.some((a) => a.change_24h != null)
  const today = span === 'day' && hasDay
  const list = week.assets
    .filter((a) => a.slot === chosen)
    .sort((a, b) => {
      if (today) return (b.change_24h ?? -Infinity) - (a.change_24h ?? -Infinity)
      if (a.points != null && b.points != null && b.points !== a.points) return b.points - a.points
      if (a.change != null && b.change != null && b.change !== a.change) return b.change - a.change
      return (b.points ?? -1) - (a.points ?? -1)
    })

  if (!activeSlots.length) return null

  return (
    <View style={{ marginTop: 16 }}>
      <Segments
        label="Lists"
        tabs={activeSlots.map((id) => ({
          count: week.assets.filter((a) => a.slot === id).length,
          id,
          label: SLOT_SHORT[id],
        }))}
        chosen={chosen}
        onChoose={setSlot}
      />
      {hasDay ? (
        <View style={{ marginTop: 12 }}>
          <Segments
            label="Move over"
            tabs={[
              { id: 'week', label: 'This week' },
              { id: 'day', label: 'Today' },
            ]}
            chosen={span}
            onChoose={setSpan}
          />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingBottom: 8 }}>
        <Text style={type.small}>{today ? 'Ranked by move in the last 24 hours' : 'Ranked by move this week'}</Text>
        <Text style={type.small}>Move · points</Text>
      </View>
      <View style={{ marginHorizontal: -16 }}>
        {list.map((a, i) => {
          const picked = myPicks?.[chosen] === a.key
          const role = picked ? (myCaptain === chosen ? 'captain' : myVice === chosen ? 'vice' : undefined) : undefined
          const sharePct = Math.round(a.share * 100)
          const metaParts = [
            ...(picked ? [role === 'captain' ? 'Your captain' : role === 'vice' ? 'Your backup' : 'Your pick'] : []),
            ...(sharePct > 0 ? [`${sharePct}% picked`] : []),
            ...(trend?.[a.key] ? ['Trending'] : []),
          ]
          return (
            <Pressable
              key={a.key}
              accessibilityLabel={`${a.name}, ${a.points != null ? `${a.points} points` : 'no price'}`}
              accessibilityRole="button"
              onPress={() => router.navigate({ pathname: '/asset', params: { key: a.key, round: week.round.id } })}
              style={({ pressed }) => ({
                alignItems: 'center',
                backgroundColor: picked ? 'rgba(169,123,255,0.08)' : pressed ? color.pitch : 'transparent',
                borderTopColor: color.line,
                borderTopWidth: 1,
                flexDirection: 'row',
                gap: 10,
                minHeight: 62,
                paddingHorizontal: 16,
                paddingVertical: 10,
              })}
            >
              <Text
                numberOfLines={1}
                style={[type.sans(14, '400', color.soft), { fontVariant: ['tabular-nums'], minWidth: 22 }]}
              >
                {today ? i + 1 : a.points != null ? i + 1 : '–'}
              </Text>
              <Coin src={a.image} name={a.name} size={36} ring={role} solana={onSolana(chosen)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={type.mono(15, '500', picked ? color.volt : color.chalk)}>
                  ${a.symbol}
                </Text>
                <Text numberOfLines={1} style={type.small}>
                  {a.name}
                  {metaParts.length ? ` · ${metaParts.join(' · ')}` : ''}
                </Text>
              </View>
              <MovePill small value={today ? a.change_24h : a.change == null ? null : a.change * 100} />
              <Text
                numberOfLines={1}
                style={[
                  type.sans(15, '500', picked ? color.volt : color.chalk),
                  { fontVariant: ['tabular-nums'], minWidth: 34, textAlign: 'right' },
                ]}
              >
                {a.points != null ? a.points.toFixed(1) : '–'}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
