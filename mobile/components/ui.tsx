import { Image } from 'expo-image'
import { ReactNode, useEffect, useId, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import { SolanaMark } from '@/components/icons'
import { DrawPath, Follow, Press } from '@/components/motion'
import { ATTRIBUTION, ATTRIBUTION_URL } from '@/lib/api'
import { clock, move } from '@/lib/format'
import { color, gutter, type } from '@/lib/theme'

// Small shared pieces, the web app's `ui.tsx` rebuilt as native views: the same coins, moves, charts and buttons.

/** A coin, stock or fund logo from Coingecko, or its initials. Tokens that live on Solana carry Solana's mark. */
export function Coin({
  src,
  name,
  size = 32,
  ring,
  solana,
}: {
  src?: string | null
  name: string
  size?: number
  ring?: 'captain' | 'vice'
  solana?: boolean
}) {
  const ringId = useId()
  const badge = Math.max(12, Math.round(size * 0.42))
  return (
    <View style={{ height: size, width: size }}>
      {/* The initials sit under the logo, so a logo that is slow or missing never leaves an empty disc. */}
      <View
        style={{
          alignItems: 'center',
          backgroundColor: color.raised,
          borderRadius: size / 2,
          height: size,
          justifyContent: 'center',
          width: size,
        }}
      >
        <Text style={type.sans(Math.max(10, Math.round(size * 0.34)), '600', color.soft)}>
          {name.trim().slice(0, 2)}
        </Text>
      </View>
      {src ? (
        <Image
          source={src}
          recyclingKey={src}
          contentFit="cover"
          style={{ borderRadius: size / 2, height: size, position: 'absolute', width: size }}
        />
      ) : null}
      {/* The captain's ring is drawn in Solana's own gradient, the backup's in white: a line round the logo, never a glow. */}
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
            <Stop stopColor={color.solA} />
            <Stop offset="1" stopColor={color.solB} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={size / 2 - (ring ? 1 : 0.5)}
          fill="none"
          stroke={
            ring === 'captain' ? `url(#${ringId})` : ring === 'vice' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.1)'
          }
          strokeWidth={ring ? 2 : 1}
        />
      </Svg>
      {solana ? (
        <View
          style={{
            alignItems: 'center',
            backgroundColor: color.night,
            borderColor: color.line,
            borderRadius: badge / 2,
            borderWidth: 1,
            bottom: -2,
            height: badge,
            justifyContent: 'center',
            position: 'absolute',
            right: -2,
            width: badge,
          }}
        >
          <SolanaMark size={badge - 4} />
        </View>
      ) : null}
    </View>
  )
}

/** A price move as a filled block, green up and red down, the way market apps show a change beside a chart. */
export function MovePill({ value, small }: { value: number | null | undefined; small?: boolean }) {
  const dir = value == null ? 'none' : value > 0.005 ? 'up' : value < -0.005 ? 'down' : 'flat'
  const fill = dir === 'up' ? color.up : dir === 'down' ? color.down : color.raised
  const tone = dir === 'up' || dir === 'down' ? color.ink : dir === 'flat' ? color.chalk : color.soft
  return (
    <View
      accessible
      accessibilityLabel={value == null ? 'no price' : `${dir} ${Math.abs(value).toFixed(2)} percent`}
      style={{
        alignItems: 'center',
        backgroundColor: fill,
        borderRadius: 8,
        minWidth: small ? 0 : 76,
        paddingHorizontal: small ? 6 : 8,
        paddingVertical: small ? 4 : 6,
      }}
    >
      <Text numberOfLines={1} style={type.mono(small ? 13 : 14, '500', tone)}>
        {value == null ? 'no price' : move(value)}
      </Text>
    </View>
  )
}

/** A small price chart. Green if it ended higher than it started, red if lower. It draws itself once, left to right. */
export function Spark({
  values,
  width = 64,
  height = 24,
  order = 0,
}: {
  values: number[] | null | undefined
  width?: number
  height?: number
  order?: number
}) {
  const fadeId = useId()
  if (!values || values.length < 2 || width <= 0) return <View style={{ height, width }} />
  const lo = Math.min(...values)
  const span = Math.max(...values) - lo || 1
  const points = values.map(
    (v, i) => [(i / (values.length - 1)) * width, height - 2 - ((v - lo) / span) * (height - 4)] as const,
  )
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const tone = values[values.length - 1] >= values[0] ? color.up : color.down
  return (
    <View style={{ height, width }}>
      {/* The tint under the line arrives after the line has drawn. */}
      <Follow order={order} style={{ position: 'absolute' }}>
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={tone} stopOpacity={0.28} />
              <Stop offset="1" stopColor={tone} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={`${line}L${width} ${height}L0 ${height}Z`} fill={`url(#${fadeId})`} />
        </Svg>
      </Follow>
      <Svg width={width} height={height}>
        <DrawPath
          points={points}
          order={order}
          fill="none"
          stroke={tone}
          strokeWidth={1.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  )
}

/**
 * Pill buttons, as market apps draw them: the one next step on a screen is white (`primary`), any other action is a
 * dark pill (`secondary`). A press shrinks the button a little, which is the whole of its motion.
 */
export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  icon,
  style,
}: {
  title: string
  onPress: () => void
  kind?: 'primary' | 'secondary'
  disabled?: boolean
  icon?: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const primary = kind === 'primary'
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          alignItems: 'center',
          backgroundColor: primary && !disabled ? color.chalk : color.raised,
          borderRadius: 999,
          flexDirection: 'row',
          gap: 8,
          justifyContent: 'center',
          minHeight: primary ? 56 : 48,
          paddingHorizontal: primary ? 28 : 18,
          paddingVertical: 10,
        },
        style,
      ]}
    >
      {icon}
      <Text
        style={[
          type.sans(primary ? 17 : 16, '500', disabled ? color.soft : primary ? color.ink : color.chalk),
          { textAlign: 'center' },
        ]}
      >
        {title}
      </Text>
    </Press>
  )
}

/**
 * One track of tabs: they sit together inside a single grey track and the chosen one is a lighter block in it, so a
 * selector never looks like a button. A track wider than the phone scrolls sideways inside the page's gutter.
 */
export function Segments<T extends string>({
  tabs,
  chosen,
  onChoose,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[]
  chosen: T
  onChoose: (id: T) => void
  label: string
}) {
  // Where each tab sits in the track, so the lighter block can travel to the chosen one instead of jumping.
  const reduced = useReducedMotion()
  const [boxes, setBoxes] = useState<Partial<Record<T, { x: number; width: number }>>>({})
  const x = useSharedValue(0)
  const width = useSharedValue(0)
  const box = boxes[chosen]
  useEffect(() => {
    if (!box) return
    // The first placement is where the block simply is; only a change of tab is a journey.
    const instant = reduced || width.value === 0
    x.value = instant ? box.x : withSpring(box.x, { damping: 18, stiffness: 260 })
    width.value = instant ? box.width : withSpring(box.width, { damping: 18, stiffness: 260 })
  }, [box, reduced, width, x])
  const block = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: width.value }))
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter }}
    >
      <View
        accessibilityLabel={label}
        accessibilityRole="tablist"
        style={{ backgroundColor: color.track, borderRadius: 12, flexDirection: 'row', gap: 2, padding: 4 }}
      >
        <Animated.View
          style={[
            {
              backgroundColor: 'rgba(255,255,255,0.16)',
              borderRadius: 9,
              bottom: 4,
              left: 0,
              position: 'absolute',
              top: 4,
            },
            block,
          ]}
        />
        {tabs.map((t) => {
          const on = t.id === chosen
          return (
            <Pressable
              key={t.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              hitSlop={{ bottom: 4, top: 4 }}
              onLayout={(e) => {
                const { x: left, width: wide } = e.nativeEvent.layout
                setBoxes((was) =>
                  was[t.id]?.x === left && was[t.id]?.width === wide
                    ? was
                    : { ...was, [t.id]: { width: wide, x: left } },
                )
              }}
              onPress={() => onChoose(t.id)}
              style={{
                alignItems: 'center',
                borderRadius: 9,
                flexDirection: 'row',
                gap: 6,
                height: 36,
                justifyContent: 'center',
                minWidth: 44,
                paddingHorizontal: 14,
              }}
            >
              <Text style={type.sans(14, '500', on ? color.chalk : color.soft)}>{t.label}</Text>
              {t.count != null ? (
                <Text
                  style={[
                    type.sans(14, '400', on ? 'rgba(255,255,255,0.75)' : color.soft),
                    { fontVariant: ['tabular-nums'] },
                  ]}
                >
                  {t.count}
                </Text>
              ) : null}
            </Pressable>
          )
        })}
      </View>
    </ScrollView>
  )
}

// The server's clock minus the phone's, in seconds. Deadlines are the server's, so countdowns run on its time.
let ahead = 0
export const syncClock = (serverNow: number) => {
  ahead = serverNow - Date.now() / 1000
}
export const serverNow = () => Date.now() / 1000 + ahead

/** Time left to a moment, as a ticking clock: "5d 22:14:03". */
export function Countdown({ until, style }: { until: number; style?: StyleProp<TextStyle> }) {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 1000)
    return () => clearInterval(id)
  }, [])
  return <Text style={[type.mono(15), style]}>{clock(until - now)}</Text>
}

/** The line under every screen that shows data: the points and lists are circe's own working, the prices Coingecko's. */
export function Disclaimer() {
  return (
    <View>
      <Text style={[type.small, { lineHeight: 20 }]}>
        A game, not advice. Points and lists are worked out by circe.
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(ATTRIBUTION_URL)}
        style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 }}
      >
        <Text style={[type.small, { textDecorationLine: 'underline' }]}>{ATTRIBUTION}</Text>
      </Pressable>
    </View>
  )
}
