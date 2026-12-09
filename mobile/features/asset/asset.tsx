import { router, useLocalSearchParams } from 'expo-router'
import { ReactNode, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon } from '@/components/icons'
import { Button, Coin, MovePill, Segments, Spark } from '@/components/ui'
import { onSolana, SLOT_SHORT } from '@/features/lists/week-lists'
import { ATTRIBUTION, ATTRIBUTION_URL, Slot } from '@/lib/api'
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
        paddingVertical: 10,
      }}
    >
      <Text style={[type.sans(15, '400', color.soft), { flexShrink: 0 }]}>{name}</Text>
      <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>{children}</View>
    </View>
  )
}

/** Coin slugs live on Coingecko's coin pages; tokenized stocks and funds do not have a coin slug URL. */
const coinLink = (slot: Slot, key: string) =>
  slot === 'blue' || slot === 'sol' || slot === 'new'
    ? `https://www.coingecko.com/en/coins/${encodeURIComponent(key)}`
    : null

/** Split Coingecko's note into individual readable facts without breaking numbers like "2,410 holders". */
function splitFacts(note: string | null | undefined): string[] {
  if (!note) return []
  return note
    .split(/,\s+|\.\s+/)
    .map((s) => s.trim().replace(/\.$/, ''))
    .filter(Boolean)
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
  const [chartTab, setChartTab] = useState<'week' | '7d'>('week')
  const query = useAsset(round, params.key)
  // Until the panel's own data arrives (or where the server has none yet), show what the week's lists already said.
  const openQuery = useOpenRound()
  const open = openQuery.data
  const listedInRound =
    open?.round.id === round
      ? open.lists
          .flatMap((l) => l.assets.map((a) => ({ ...a, list: l.title, rule: l.rule, slot: l.slot })))
          .find((a) => a.key === params.key)
      : undefined
  // Cross-reference the open round's Coingecko facts (market cap, volume, on-chain safety) for live-week assets too.
  const listedAny =
    listedInRound ??
    open?.lists
      .flatMap((l) => l.assets.map((a) => ({ ...a, list: l.title, rule: l.rule, slot: l.slot })))
      .find((a) => a.key === params.key)

  // A week that has started carries every asset's own week, which is enough for the panel without its own route.
  const playedQuery = useRound(round)
  const played = playedQuery.data
  const scored = played?.assets.find((a) => a.key === params.key)
  const slotAssets = scored ? played!.assets.filter((a) => a.slot === scored.slot) : []
  const inList = slotAssets.filter((a) => a.points != null).map((a) => a.points!)
  const moves = slotAssets.filter((a) => a.change != null).map((a) => ({ key: a.key, moved: a.change!, name: a.name }))
  const sortedMoves = moves.map((m) => m.moved).sort((a, b) => a - b)
  const best = moves.reduce<(typeof moves)[number] | null>((top, m) => (!top || m.moved > top.moved ? m : top), null)
  const middle = sortedMoves.length
    ? (sortedMoves[(sortedMoves.length - 1) >> 1] + sortedMoves[sortedMoves.length >> 1]) / 2
    : null
  const totalSquads = played ? (played.seal?.squads ?? played.table.length) : 0

  const fromWeek = scored && {
    ...scored,
    change_7d: listedAny?.change_7d ?? null,
    link: coinLink(scored.slot, scored.key),
    list: listedAny?.list ?? SLOT_SHORT[scored.slot],
    note: listedAny?.note ?? null,
    rule: listedAny?.rule ?? '',
    spark: listedAny?.spark ?? null,
    week: {
      at: scored.points == null ? null : 1 + inList.filter((p) => p > scored.points!).length,
      best: best ? { moved: best.moved, name: best.name, self: best.key === scored.key } : null,
      final: played!.round.status === 'final',
      middle,
      moved: scored.change,
      path: null,
      picked: Math.round(scored.share * totalSquads),
      points: scored.points,
      price: scored.price,
      round,
      size: inList.length,
      start: scored.price_start,
    },
  }
  const d =
    query.data ??
    (listedInRound
      ? {
          ...listedInRound,
          link: coinLink(listedInRound.slot, listedInRound.key),
          spark: listedInRound.spark ?? null,
          week: null,
        }
      : (fromWeek ?? null))
  const w = d?.week
  const facts = splitFacts(d?.note)
  const strong = type.sans(15, '500')
  const loading = query.isFetching || openQuery.isFetching || playedQuery.isFetching
  const hasWeekPath = !!(w?.path && w.path.length > 1)
  const hasSpark = !!(d?.spark && d.spark.length > 1)
  const activeChart =
    hasWeekPath && hasSpark ? (chartTab === 'week' ? w!.path! : d!.spark!) : hasWeekPath ? w!.path! : (d?.spark ?? null)
  const activeChartLabel = hasWeekPath && (!hasSpark || chartTab === 'week') ? `Week ${w!.round}` : 'Last 7 days'
  const pickSharePct = w && totalSquads > 0 ? Math.round((w.picked / totalSquads) * 100) : null

  return (
    <View style={{ backgroundColor: color.pitch, flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 40)}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          {d ? <Coin src={d.image} name={d.name} size={48} solana={onSolana(d.slot)} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={type.sans(20, '600')}>
              {d ? d.name : loading ? 'Loading' : 'Not found'}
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
            hitSlop={4}
            onPress={() => router.back()}
            style={{
              alignItems: 'center',
              borderColor: color.line,
              borderRadius: 22,
              borderWidth: 1,
              height: 44,
              justifyContent: 'center',
              width: 44,
            }}
          >
            <Icon name="close" size={18} />
          </Pressable>
        </View>

        {!d && !loading ? (
          <View style={{ gap: 16, marginTop: 20 }}>
            <Text accessibilityRole="alert" style={type.sans(15, '400', color.soft)}>
              {query.isError ? query.error.message : 'This asset could not be loaded.'}
            </Text>
            <Button
              kind="secondary"
              title="Try again"
              onPress={() => void Promise.all([query.refetch(), openQuery.refetch(), playedQuery.refetch()])}
            />
          </View>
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
              <Text
                adjustsFontSizeToFit
                minimumFontScale={0.65}
                numberOfLines={1}
                style={[type.display(40), { flexShrink: 1, fontVariant: ['tabular-nums'] }]}
              >
                {d.price != null ? usd(d.price) : 'No price'}
              </Text>
              <MovePill value={w?.moved != null ? w.moved * 100 : d.change_7d} />
            </View>
            {hasWeekPath && hasSpark ? (
              <View style={{ marginTop: 16 }}>
                <Segments
                  label="Price chart range"
                  tabs={[
                    { id: 'week', label: `Week ${w!.round}` },
                    { id: '7d', label: 'Last 7 days' },
                  ]}
                  chosen={chartTab}
                  onChoose={setChartTab}
                />
              </View>
            ) : null}
            {activeChart && activeChart.length > 1 ? (
              <>
                <View style={{ marginTop: 16 }}>
                  <Spark values={activeChart} width={width} height={132} />
                </View>
                <View
                  style={{
                    columnGap: 12,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    marginTop: 8,
                    rowGap: 4,
                  }}
                >
                  <Text style={type.mono(13, '400', color.soft)}>Low {usd(Math.min(...activeChart))}</Text>
                  <Text style={type.mono(13, '400', color.soft)}>High {usd(Math.max(...activeChart))}</Text>
                </View>
                <Text style={[type.small, { marginTop: 4 }]}>{activeChartLabel}</Text>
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
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    {w.start != null && w.price != null ? (
                      <Text style={[type.mono(13, '400', color.soft), { textAlign: 'right' }]}>
                        {usd(w.start)} → {usd(w.price)}
                      </Text>
                    ) : null}
                    {w.moved != null ? (
                      <Text
                        style={[type.mono(14, '500', w.moved >= 0 ? color.up : color.down), { textAlign: 'right' }]}
                      >
                        {move(w.moved * 100)}
                      </Text>
                    ) : null}
                  </View>
                </Row>
                {w.best ? (
                  <Row name="List leader">
                    <Text style={[type.sans(15, '500'), { textAlign: 'right' }]}>
                      {w.best.self ? 'This one' : `${w.best.name} `}
                      {!w.best.self ? (
                        <Text style={type.mono(14, '500', w.best.moved >= 0 ? color.up : color.down)}>
                          {move(w.best.moved * 100)}
                        </Text>
                      ) : null}
                    </Text>
                  </Row>
                ) : null}
                {w.middle != null ? (
                  <Row name="List middle">
                    <Text style={type.mono(14, '500', w.middle >= 0 ? color.up : color.down)}>
                      {move(w.middle * 100)}
                    </Text>
                  </Row>
                ) : null}
                <Row name="Picked by">
                  <Text style={strong}>
                    {w.picked} {w.picked === 1 ? 'squad' : 'squads'}
                    {pickSharePct != null ? (
                      <Text style={type.sans(14, '400', color.soft)}> · {pickSharePct}%</Text>
                    ) : null}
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
                    style={{
                      borderTopColor: color.line,
                      borderTopWidth: 1,
                      justifyContent: 'center',
                      minHeight: 48,
                      paddingVertical: 10,
                    }}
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
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(ATTRIBUTION_URL)}
                style={{ justifyContent: 'center', minHeight: 44 }}
              >
                <Text style={[type.sans(14, '400', color.soft), { textDecorationLine: 'underline' }]}>
                  {ATTRIBUTION}
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  )
}
