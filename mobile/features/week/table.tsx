import { Text, View } from 'react-native'
import { Icon } from '@/components/icons'
import { TableRow } from '@/lib/api'
import { color, type } from '@/lib/theme'

/** One line of a week's table: place, name and points. This phone's own player is "You", in violet. */
export function StandingRow({
  row,
  you,
  first,
  muted,
  expandable,
  expanded,
}: {
  row: TableRow
  you: boolean
  first?: boolean
  muted?: boolean
  expandable?: boolean
  expanded?: boolean
}) {
  const tone = you ? color.volt : muted ? color.soft : color.chalk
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
      <Text
        numberOfLines={1}
        style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'], minWidth: 28 }]}
      >
        {row.place ?? (muted ? '–' : '')}
      </Text>
      <Text numberOfLines={1} style={[type.sans(16, '500', tone), { flex: 1, minWidth: 0 }]}>
        {you ? 'You' : row.nickname}
      </Text>
      <Text style={[type.sans(17, '500', tone), { fontVariant: ['tabular-nums'] }]}>
        {row.total == null ? 'In' : row.total.toFixed(1)}
      </Text>
      {expandable ? <Icon name={expanded ? 'up' : 'down'} size={16} tone={color.soft} /> : null}
    </View>
  )
}
