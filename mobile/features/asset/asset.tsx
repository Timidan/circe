import { router, useLocalSearchParams } from 'expo-router'
import { ReactNode, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon } from '@/components/icons'
import { Coin, MovePill, Spark } from '@/components/ui'
import { onSolana, SLOT_SHORT } from '@/features/lists/week-lists'
import { ATTRIBUTION, ATTRIBUTION_URL } from '@/lib/api'
import { move, ordinal, usd } from '@/lib/format'
import { useAsset, useOpenRound, useRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View
      style={{
        alignItems: 'center',
        borderTopColor: color.line,
        borderTopWidth: 1,
        flexDirection: 'row',
        gap: 12,
        justifyContent: 'space-between',
        minHeight: 48,
      }}
    >
      <Text style={type.sans(15, '400', color.soft)}>{name}</Text>
      <View style={{ flexShrink: 1 }}>{children}</View>
    </View>
  )
}

/**
 * One asset, opened from any list, card or dock: its price and last 7 days, where it stands in its list once the week
 * is scoring, the rule its list is built by, and its page on Coingecko. Nothing here is anyone's pick.
 */
export function AssetScreen() {
  const params = useLocalSearchParams<{ round: string; key: string }>()
  const round = Number(params.round)
  const insets = useSafeAreaInsets()
  const [width, setWidth] = useState(0)
  const query = useAsset(round, params.key)
  // Until the panel's own data arrives (or where the server has none yet), show what the week's lists already said.
  const open = useOpenRound().data
  const listed =
    open?.round.id === round
      ? open.lists
          .flatMap((l) => l.assets.map((a) => ({ ...a, list: l.title, rule: l.rule, slot: l.slot })))
          .find((a) => a.key === params.key)
      : undefined
  // A week that has started carries every asset's own week, which is enough for the panel without its own route.
  const played = useRound(round).data
  const scored = played?.assets.find((a) => a.key === params.key)
  const inList = scored
    ? played!.assets.filter((a) => a.slot === scored.slot && a.points != null).map((a) => a.points!)
    : []
  const fromWeek = scored && {
    ...scored,
    change_7d: null,
    link: null,
    list: SLOT_SHORT[scored.slot],
    note: null,
    rule: '',
    spark: null,
    week: {
      at: scored.points == null ? null : 1 + inList.filter((p) => p > scored.points!).length,
      best: null,
      final: played!.round.status === 'final',
      middle: null,
      moved: scored.change,
      picked: Math.round(scored.share * (played!.seal?.squads ?? played!.table.length)),
      points: scored.points,
      price: scored.price,
      round,
      size: inList.length,
      start: scored.price_start,
    },
  }
  const d =
    query.data ?? (listed ? { ...listed, link: null, spark: listed.spark ?? null, week: null } : (fromWeek ?? null))
  const w = d?.week
  const facts = d?.note ? d.note.split(', ') : []
  const strong = type.sans(15, '500')

  return (
    <View style={{ backgroundColor: color.pitch, flex: 1, paddingTop: insets.top }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 40)}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          {d ? <Coin src={d.image} name={d.name} size={48} solana={onSolana(d.slot)} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={type.sans(20, '600')}>
              {d ? d.name : query.isFetching || !played ? 'Loading' : 'Not found'}
            </Text>
            {d ? (
              <Text numberOfLines={1} style={type.sans(14, '400', color.soft)}>
                <Text style={type.mono(14, '400', color.soft)}>${d.symbol}</Text> · {d.list}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityLabel="Close"
            accessibilityRole="button"
            hitSlop={6}
            onPress={() => router.back()}
            style={{
              alignItems: 'center',
              borderColor: color.line,
              borderRadius: 20,
              borderWidth: 1,
              height: 40,
              justifyContent: 'center',
              width: 40,
            }}
          >
            <Icon name="close" size={18} />
          </Pressable>
        </View>

        {!d && !query.isFetching ? (
          <Text style={[type.sans(15, '400', color.soft), { marginTop: 16 }]}>
            {query.isError ? query.error.message : 'This asset could not be loaded. Close and try again.'}
          </Text>
        ) : null}

        {d ? (
          <>
            <View
              style={{
                alignItems: 'flex-end',
                flexDirection: 'row',
                gap: 12,
                justifyContent: 'space-between',
                marginTop: 20,
              }}
            >
              <Text style={type.mono(34)}>{d.price != null ? usd(d.price) : 'No price'}</Text>
              <MovePill value={d.change_7d ?? (w?.moved == null ? null : w.moved * 100)} />
            </View>
            {d.spark && d.spark.length > 1 ? (
              <>
                <View style={{ marginTop: 16 }}>
                  <Spark values={d.spark} width={width} height={132} />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={type.mono(13, '400', color.soft)}>Low {usd(Math.min(...d.spark))}</Text>
                  <Text style={type.small}>Last 7 days</Text>
                  <Text style={type.mono(13, '400', color.soft)}>High {usd(Math.max(...d.spark))}</Text>
                </View>
              </>
            ) : null}

            {w ? (
              <View style={{ marginTop: 24 }}>
                <Text style={[type.sans(16, '500'), { paddingBottom: 8 }]}>
                  Week {w.round}{' '}
                  <Text style={{ color: w.final ? color.soft : color.volt, fontWeight: '400' }}>
                    {w.final ? 'Final' : 'Live'}
                  </Text>
                </Text>
                <Row name="Place in its list">
                  <Text style={strong}>{w.at != null ? `${ordinal(w.at)} of ${w.size}` : 'No price'}</Text>
                </Row>
                <Row name="Points for that place">
                  <Text style={strong}>{w.points ?? 'None'}</Text>
                </Row>
                <Row name="Since the deadline">
                  <Text style={[type.mono(14), { textAlign: 'right' }]}>
                    {w.start != null && w.price != null ? `${usd(w.start)} → ${usd(w.price)}` : ''}
                    {w.moved != null ? (
                      <Text style={{ color: w.moved >= 0 ? color.up : color.down }}> {move(w.moved * 100)}</Text>
                    ) : null}
                  </Text>
                </Row>
                {w.best && w.middle != null ? (
                  <Row name={w.best.self ? 'Best in its list' : 'Best in the list'}>
                    <Text numberOfLines={1} style={[type.sans(15), { textAlign: 'right' }]}>
                      {w.best.self ? 'This one' : `${w.best.name} ${move(w.best.moved * 100)}`}
                      <Text style={{ color: color.soft }}> · middle {move(w.middle * 100)}</Text>
                    </Text>
                  </Row>
                ) : null}
                <Row name="Picked by">
                  <Text style={strong}>
                    {w.picked} {w.picked === 1 ? 'squad' : 'squads'}
                  </Text>
                </Row>
              </View>
            ) : null}

            {facts.length ? (
              <View style={{ marginTop: 24 }}>
                <Text style={[type.sans(16, '500'), { paddingBottom: 8 }]}>From Coingecko</Text>
                {facts.map((f) => (
                  <View
                    key={f}
                    style={{ borderTopColor: color.line, borderTopWidth: 1, justifyContent: 'center', minHeight: 48 }}
                  >
                    <Text style={type.sans(15)}>{f[0].toUpperCase() + f.slice(1)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {d.rule ? (
              <View style={{ marginTop: 24 }}>
                <Text style={type.sans(16, '500')}>How this list is made</Text>
                <Text style={[type.sans(14, '400', color.soft), { lineHeight: 20, marginTop: 4 }]}>{d.rule}</Text>
              </View>
            ) : null}

            <View
              style={{ alignItems: 'center', columnGap: 16, flexDirection: 'row', flexWrap: 'wrap', marginTop: 20 }}
            >
              {d.link ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(d.link!)}
                  style={{ alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 44 }}
                >
                  <Text style={type.sans(14, '500', color.volt)}>{d.name} on Coingecko</Text>
                  <Icon name="external" size={16} tone={color.volt} />
                </Pressable>
              ) : null}
              <Text
                accessibilityRole="link"
                onPress={() => void Linking.openURL(ATTRIBUTION_URL)}
                style={[type.sans(14, '400', color.soft), { textDecorationLine: 'underline' }]}
              >
                {ATTRIBUTION}
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  )
}
