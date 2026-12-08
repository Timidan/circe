import { Text, View } from 'react-native'
import { TableRow } from '@/lib/api'
import { color, type } from '@/lib/theme'

/** One line of a week's table: place, name and points. This phone's own player is "You", in violet. */
export function StandingRow({ row, you, first }: { row: TableRow; you: boolean; first?: boolean }) {
  const tone = you ? color.volt : color.chalk
  return (
    <View
      style={{
        alignItems: 'center',
        borderTopColor: color.line,
        borderTopWidth: first ? 0 : 1,
        flexDirection: 'row',
        gap: 8,
        minHeight: 56,
      }}
    >
      <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'], width: 28 }]}>
        {row.place ?? ''}
      </Text>
      <Text numberOfLines={1} style={[type.sans(16, '500', tone), { flex: 1 }]}>
        {you ? 'You' : row.nickname}
      </Text>
      <Text style={[type.sans(17, '500', tone), { fontVariant: ['tabular-nums'] }]}>
        {row.total == null ? 'In' : row.total.toFixed(1)}
      </Text>
    </View>
  )
}
