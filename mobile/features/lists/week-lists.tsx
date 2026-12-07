import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Coin, MovePill, Segments, Spark } from '@/components/ui'
import { Asset, List, Slot } from '@/lib/api'
import { usd } from '@/lib/format'
import { color, type } from '@/lib/theme'

/** Each list's name on a tab. */
export const SLOT_SHORT: Record<Slot, string> = {
  blue: 'Blue chip',
  sol: 'Solana',
  new: 'New',
  stock: 'Stock',
  gold: 'Gold or fund',
}

/** Tokens in these two lists live on Solana and carry its mark. */
export const onSolana = (slot: Slot) => slot === 'sol' || slot === 'new'

/** One asset: logo, ticker and name, price, its last 7 days as a chart when the server sends one, and its move. */
export function AssetRow({ asset, slot, onPress }: { asset: Asset; slot: Slot; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? color.pitch : 'transparent',
        borderTopColor: color.line,
        borderTopWidth: 1,
        flexDirection: 'row',
        gap: 12,
        marginHorizontal: -16,
        minHeight: 64,
        paddingHorizontal: 16,
        paddingVertical: 8,
      })}
    >
      <Coin src={asset.image} name={asset.name} size={36} solana={onSolana(slot)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={type.mono(15, '500')}>
          ${asset.symbol}
        </Text>
        <Text numberOfLines={1} style={type.small}>
          {asset.name}
        </Text>
      </View>
      {asset.spark ? (
        <Spark values={asset.spark} width={64} height={28} />
      ) : (
        <Text style={type.mono(14, '400', color.soft)}>{usd(asset.price)}</Text>
      )}
      <MovePill value={asset.change_7d} />
    </Pressable>
  )
}

/** This week's five lists, one tab each, with the rule each list is built by. */
export function WeekLists({ lists, onOpen }: { lists: List[]; onOpen?: (asset: Asset, slot: Slot) => void }) {
  const shown = lists.filter((l) => l.assets.length)
  const [chosen, setChosen] = useState<Slot | undefined>(shown[0]?.slot)
  // A refresh can empty the chosen list: show the first one rather than nothing.
  const list = shown.find((l) => l.slot === chosen) ?? shown[0]
  if (!list) return <Text style={type.sans(15, '400', color.soft)}>Lists being prepared</Text>
  return (
    <View>
      <Segments
        label="Pick lists"
        tabs={shown.map((l) => ({ count: l.assets.length, id: l.slot, label: SLOT_SHORT[l.slot] }))}
        chosen={list.slot}
        onChoose={setChosen}
      />
      <Text style={[type.small, { lineHeight: 19, marginTop: 14 }]}>{list.rule}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, paddingBottom: 8 }}>
        <Text style={type.small}>{list.title}</Text>
        <Text style={type.small}>Last 7 days</Text>
      </View>
      {list.assets.map((a) => (
        <AssetRow key={a.key} asset={a} slot={list.slot} onPress={onOpen ? () => onOpen(a, list.slot) : undefined} />
      ))}
    </View>
  )
}
