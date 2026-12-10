import { useState } from 'react'
import { Text, View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import { DrawPath, Follow } from '@/components/motion'
import { serverNow } from '@/components/ui'
import { Race as RaceData, RoundView } from '@/lib/api'
import { weekday } from '@/lib/format'
import { color, type } from '@/lib/theme'

// The week as a race: one line per player, their points as the table stood through the week. Everyone starts level at
// the deadline and the lines part as prices move. The empty part on the right is the time still to play.

const H = 190
/** Room kept on the right for a name at the end of each line. */
const NAMES = 110
/** For a visitor, names are written at the end of this many lines at most, from the top. */
const NAMED = 4

export function Race({ round, race }: { round: RoundView; race: RaceData }) {
  const [width, setWidth] = useState(0)
  const W = Math.max(0, width - NAMES)
  const span = round.ends_at - round.deadline
  const final = round.status === 'final'
  // Each line ends on the score in the table: live now, or final at the end of the week.
  const end = final || span <= 0 ? 1 : Math.min(1, Math.max(0, (serverNow() - round.deadline) / span))
  const lines = race.runners
    .filter((r) => r.total != null)
    .map((r) => ({
      ...r,
      pts: [
        ...r.values
          .slice(0, race.x.length)
          .map((v, i) => [race.x[i], v] as const)
          .filter(([t]) => t < end),
        [end, r.total!] as const,
      ],
    }))
    .sort((a, b) => b.total! - a.total!)
  if (!lines.length) return null
  const all = lines.flatMap((l) => l.pts.map(([, v]) => v))
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const pad = (hi - lo || 1) * 0.14
  const yOf = (v: number) => H - ((v - lo + pad) / (hi - lo + 2 * pad)) * H
  const start = lines[0].pts[0][1]
  // Your line is named with the leader and whoever is just ahead of you, the one you are chasing. Naming the top few
  // instead pushed their labels down beside your line when they finished close together.
  const meIdx = lines.findIndex((l) => l.me)
  const named = [
    ...new Set(
      meIdx < 0
        ? lines.slice(0, lines.length <= NAMED + 1 ? lines.length : NAMED)
        : [lines[0], lines[Math.max(0, meIdx - 1)], lines[meIdx]],
    ),
  ]
  // Labels sit at their line's end. Ones that would overlap are moved apart top to bottom, then clamped from the bottom up.
  const labels = named
    .map((l) => ({ l, y: Math.max(9, Math.min(H - 10, yOf(l.total!))) }))
    .sort((a, b) => a.y - b.y)
    .reduce<{ l: (typeof lines)[number]; y: number }[]>(
      (out, cur) => [...out, { ...cur, y: Math.max(cur.y, (out.at(-1)?.y ?? -100) + 19) }],
      [],
    )
  for (let idx = labels.length - 1; idx >= 0; idx--) {
    const maxY = idx === labels.length - 1 ? H - 10 : labels[idx + 1].y - 19
    if (labels[idx].y > maxY) labels[idx].y = Math.max(9, maxY)
  }
  const today = final ? -1 : Math.min(6, Math.floor(end * 7))
  const tone = (l: (typeof lines)[number], i: number) => (l.me ? color.volt : i === 0 ? color.chalk : color.edge)

  return (
    <View
      accessible
      accessibilityLabel={`Points through week ${round.id}: ${lines.map((l) => `${l.me ? 'You' : l.name} ${l.total!.toFixed(1)}`).join(', ')}`}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <View style={{ height: H }}>
        {W > 0 ? (
          <>
            <Svg width={W} height={H}>
              {/* Where everyone started: above it a squad has gained on the field, below it lost. */}
              <Line
                x1={0}
                x2={W}
                y1={yOf(start)}
                y2={yOf(start)}
                stroke={color.line}
                strokeWidth={1.5}
                strokeDasharray="2 6"
              />
              {/* Drawn last to first, so the leader and then your own line sit on top. */}
              {lines
                .map((l, i) => ({ i, l }))
                .sort((a, b) => Number(a.l.me ?? false) - Number(b.l.me ?? false) || b.i - a.i)
                .map(({ l, i }) => (
                  <DrawPath
                    key={l.id}
                    points={l.pts.map(([t, v]) => [t * W, yOf(v)] as const)}
                    fill="none"
                    stroke={tone(l, i)}
                    strokeWidth={l.me ? 2.5 : i === 0 ? 2 : 1.25}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ))}
            </Svg>
            {labels.map(({ l, y }) => (
              <Follow
                key={l.id}
                order={4}
                style={{
                  alignItems: 'baseline',
                  flexDirection: 'row',
                  gap: 4,
                  left: end * W + 8,
                  position: 'absolute',
                  top: Math.min(H - 16, Math.max(0, y - 9)),
                }}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    type.sans(
                      13,
                      l.me || l === lines[0] ? '500' : '400',
                      l.me ? color.volt : l === lines[0] ? color.chalk : color.soft,
                    ),
                    { maxWidth: 64 },
                  ]}
                >
                  {l.me ? 'You' : l.name}
                </Text>
                <Text
                  style={[
                    type.sans(13, '400', l.me ? color.volt : l === lines[0] ? color.chalk : color.soft),
                    { fontVariant: ['tabular-nums'] },
                  ]}
                >
                  {l.total!.toFixed(1)}
                </Text>
              </Follow>
            ))}
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', paddingRight: NAMES, paddingTop: 8 }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ alignItems: 'center', flex: 1 }}>
            <View
              style={{
                backgroundColor: i === today ? color.raised : 'transparent',
                borderRadius: 8,
                paddingHorizontal: 3,
                paddingVertical: 4,
              }}
            >
              <Text style={type.sans(12, i === today ? '500' : '400', i === today ? color.chalk : color.soft)}>
                {weekday(round.deadline + (i + 0.5) * (span / 7))}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}
