import { ReactNode, useEffect, useRef } from 'react'
import {
  GestureResponderEvent,
  Pressable,
  PressableProps,
  StyleProp,
  TextInput,
  TextStyle,
  ViewStyle,
} from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated'
import { Path, PathProps } from 'react-native-svg'

// circe's motion, in one place. Every piece explains or confirms something: a line draws the way its week ran, a
// score counts up to where it stands, a pick lands in its place, a press answers the finger. All of it runs on the UI
// thread (Reanimated), and Android's "remove animations" setting skips it: the resting state is always the final one.

/** The web app's curve: quick away, slow to rest. */
export const ease = Easing.bezier(0.2, 0, 0, 1)
/** A release that overshoots a little and settles: the follow-through after a press or a landing. */
const settle = { damping: 14, mass: 0.9, stiffness: 240 }

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

/**
 * Anything pressable. It shrinks a little as the finger lands (the anticipation of the action) and springs back on
 * release, so a tap always answers before the screen does.
 */
export function Press({
  children,
  style,
  depth = 0.04,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  /** How far it shrinks, as a share of its size. */ depth?: number
}) {
  const down = useSharedValue(0)
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.value * depth }] }))
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        down.value = withTiming(1, { duration: 90, easing: ease })
        onPressIn?.(e)
      }}
      onPressOut={(e: GestureResponderEvent) => {
        down.value = withSpring(0, settle)
        onPressOut?.(e)
      }}
      style={[style, pressed]}
    >
      {children}
    </AnimatedPressable>
  )
}

/** A block arriving: up a short way and in, a beat after the one before it (`order`), so a screen reads top to bottom. */
export function Rise({
  children,
  order = 0,
  style,
}: {
  children: ReactNode
  order?: number
  style?: StyleProp<ViewStyle>
}) {
  return (
    <Animated.View
      entering={FadeInDown.duration(380)
        .delay(order * 70)
        .easing(ease)}
      style={style}
    >
      {children}
    </Animated.View>
  )
}

/** A thing landing in its place, with a small overshoot: a coin dropping into the dock, a chosen captain. */
export function Pop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={ZoomIn.springify().damping(11).stiffness(230)} style={style}>
      {children}
    </Animated.View>
  )
}

const AnimatedNumber = Animated.createAnimatedComponent(TextInput)

/**
 * A score that counts up to where it stands, fast at first and slowing into the figure. It counts from zero the first
 * time and from the last figure after that, so a live score that moves is seen to move.
 */
export function CountUp({
  value,
  decimals = 1,
  order = 0,
  style,
}: {
  value: number
  decimals?: number
  order?: number
  style?: StyleProp<TextStyle>
}) {
  const n = useSharedValue(0)
  useEffect(() => {
    n.value = withDelay(order * 70, withTiming(value, { duration: 950, easing: Easing.out(Easing.cubic) }))
  }, [n, order, value])
  // The figure is written straight to the native text, with no React render per frame.
  const animatedProps = useAnimatedProps(() => ({ text: n.value.toFixed(decimals) }) as object)
  return (
    <AnimatedNumber
      accessibilityLabel={value.toFixed(decimals)}
      animatedProps={animatedProps}
      // Laid out at the width of the final figure, so nothing beside it shifts while it counts.
      defaultValue={value.toFixed(decimals)}
      editable={false}
      pointerEvents="none"
      style={[style, { includeFontPadding: false, margin: 0, padding: 0 }]}
      underlineColorAndroid="transparent"
    />
  )
}

const AnimatedPath = Animated.createAnimatedComponent(Path)

/**
 * A chart line that draws itself once, left to right, the way the prices came in. After that first time it only
 * follows its data: a refresh moves the line without replaying the drawing.
 */
export function DrawPath({
  points,
  order = 0,
  ...rest
}: { points: (readonly [number, number])[]; order?: number } & Omit<PathProps, 'd'>) {
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const length = points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0)
  const drawn = useSharedValue(0)
  const played = useRef(false)
  useEffect(() => {
    if (played.current) return
    played.current = true
    drawn.value = withDelay(150 + order * 70, withTiming(1, { duration: 900, easing: ease }))
  }, [drawn, order])
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }))
  return <AnimatedPath {...rest} d={d} animatedProps={animatedProps} strokeDasharray={[length, length]} />
}

/** What sits under a drawn line (its tint, its labels): it fades in as the line arrives, never before it. */
export function Follow({
  children,
  order = 0,
  style,
}: {
  children: ReactNode
  order?: number
  style?: StyleProp<ViewStyle>
}) {
  const shown = useSharedValue(0)
  useEffect(() => {
    shown.value = withDelay(500 + order * 70, withTiming(1, { duration: 600, easing: ease }))
  }, [order, shown])
  return <Animated.View style={[style, useAnimatedStyle(() => ({ opacity: shown.value }))]}>{children}</Animated.View>
}
