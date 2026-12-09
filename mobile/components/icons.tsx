import { ReactNode, useEffect, useId, useState } from 'react'
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { color } from '@/lib/theme'

// circe's own icons, the web app's set: one 24px grid, one 1.75 stroke, round ends. Outline is the resting form;
// `filled` is the active form, used by the tab bar.

const PATHS = {
  // The brand's arc and ball: this week's game.
  week: (c, f) => (
    <>
      <Path d="M3 18.25Q9.5-3.75 17.11 13" />
      <Circle cx="18.25" cy="15.5" r="2.75" fill={f ? c : 'none'} />
    </>
  ),
  // A card with a plus: add your five.
  pick: (c, f) => (
    <>
      <Rect x="4" y="4" width="16" height="16" rx="5" fill={f ? c : 'none'} />
      <Path d="M12 8.5v7M8.5 12h7" stroke={f ? color.night : c} />
    </>
  ),
  // A cup: the leagues you play in.
  leagues: (c, f) => (
    <>
      <Path d="M8 4h8v5a4 4 0 0 1-8 0Z" fill={f ? c : 'none'} />
      <Path d="M8 6H5.6A1.6 1.6 0 0 0 4 7.6 3.4 3.4 0 0 0 7.4 11H8M16 6h2.4A1.6 1.6 0 0 1 20 7.6 3.4 3.4 0 0 1 16.6 11H16" />
      <Path d="M12 13v3.5" />
      <Path d="M8.5 20h7l-1-3.5h-5Z" fill={f ? c : 'none'} />
    </>
  ),
  you: (c, f) => (
    <>
      <Circle cx="12" cy="8" r="3.5" fill={f ? c : 'none'} />
      <Path d="M5 19.5c1.2-3.6 3.8-5.5 7-5.5s5.8 1.9 7 5.5" fill={f ? c : 'none'} />
    </>
  ),
  share: () => (
    <>
      <Path d="M12 14.5V4M8.2 7.6 12 3.8l3.8 3.8" />
      <Path d="M5 12v6.4A1.6 1.6 0 0 0 6.6 20h10.8a1.6 1.6 0 0 0 1.6-1.6V12" />
    </>
  ),
  copy: () => (
    <>
      <Rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <Path d="M15.5 8.5V6.1A1.6 1.6 0 0 0 13.9 4.5H6.1A1.6 1.6 0 0 0 4.5 6.1v7.8a1.6 1.6 0 0 0 1.6 1.6h2.4" />
    </>
  ),
  check: () => <Path d="M5 12.5 10 17.5 19 7" />,
  close: () => <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  left: () => <Path d="M14.5 6 8.5 12l6 6" />,
  right: () => <Path d="M9.5 6l6 6-6 6" />,
  down: () => <Path d="M6 9.5l6 6 6-6" />,
  up: () => <Path d="M6 14.5l6-6 6 6" />,
  info: () => (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 11v5M12 8.2h.01" />
    </>
  ),
  external: () => (
    <>
      <Path d="M14 4.5h5.5V10M19.5 4.5 11 13" />
      <Path d="M17 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8.5A1.5 1.5 0 0 1 6 7h4" />
    </>
  ),
  // The safety net boost: the worst pick is protected.
  shield: () => (
    <>
      <Path d="M12 3.5 19 6v5.6c0 4.2-2.9 7.5-7 8.9-4.1-1.4-7-4.7-7-8.9V6Z" />
      <Path d="M9.2 12.2 11.2 14.2 15 10.3" />
    </>
  ),
  // The captain ×3 boost: three steps up.
  triple: () => <Path d="M7 10l5-5 5 5M7 14.5l5-5 5 5M7 19l5-5 5 5" />,
  wallet: () => (
    <>
      <Rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <Path d="M20.5 9.5h-4a2.5 2.5 0 0 0 0 5h4" />
      <Path d="M16.5 12h.01" />
    </>
  ),
  clock: () => (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M12 7.5V12l3 2" />
    </>
  ),
} satisfies Record<string, (tone: string, filled?: boolean) => ReactNode>

export type IconName = keyof typeof PATHS

export function Icon({
  name,
  size = 20,
  tone = color.chalk,
  filled,
}: {
  name: IconName
  size?: number
  tone?: string
  filled?: boolean
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={tone}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name](tone, filled)}
    </Svg>
  )
}

// The mark's arc, as a quadratic curve: where the ball starts, the pull, and where the arc ends.
const ARC = { from: [7, 53], pull: [25, -9], to: [51, 39] } as const
// The arc's length, and how far along it the ball is at each tenth of its flight. The curve is fastest at its two
// ends, so the drawn line is tied to the ball through this table; tied to time alone, its tip runs ahead of the ball.
const ARC_LENGTH = 74.93
const ALONG = [0, 0.159, 0.291, 0.397, 0.481, 0.548, 0.609, 0.676, 0.76, 0.868, 1]
/** Where the ball rests: just past the end of the arc, as if it has dropped off it. */
const REST = [53, 45] as const
let flown = false

const AnimatedArc = Animated.createAnimatedComponent(Path)
const AnimatedBall = Animated.createAnimatedComponent(Ellipse)

/**
 * circe's mark: one arc and a ball, the flight of a pass and the shape of a price chart. With `fly`, the ball travels
 * the arc once as the app opens, drawing it as it goes, and lands with a small squash. Once per launch, never again
 * on the way between screens.
 */
export function Mark({ size = 28, dot = color.volt, fly }: { size?: number; dot?: string; fly?: boolean }) {
  const reduced = useReducedMotion()
  const [first] = useState(() => !!fly && !flown)
  const animate = first && !reduced
  const t = useSharedValue(animate ? 0 : 1)
  const squash = useSharedValue(0)
  useEffect(() => {
    if (!animate) {
      t.value = 1
      squash.value = 0
      return
    }
    flown = true
    t.value = withDelay(250, withTiming(1, { duration: 760, easing: Easing.bezier(0.3, 0, 0.3, 1) }))
    // The landing: flatter and wider for a moment, then back to round.
    squash.value = withDelay(
      1010,
      withSequence(withTiming(1, { duration: 90 }), withSpring(0, { damping: 9, stiffness: 260 })),
    )
  }, [animate, squash, t])
  const arc = useAnimatedProps(() => {
    const at = Math.min(9, Math.floor(t.value * 10))
    const along = ALONG[at] + (ALONG[at + 1] - ALONG[at]) * (t.value * 10 - at)
    return { strokeDashoffset: ARC_LENGTH * (1 - along) }
  })
  const ball = useAnimatedProps(() => {
    const u = 1 - t.value
    // A point on the arc, eased toward the resting place as it nears the end.
    const x =
      u * u * ARC.from[0] +
      2 * u * t.value * ARC.pull[0] +
      t.value * t.value * ARC.to[0] +
      (REST[0] - ARC.to[0]) * t.value
    const y =
      u * u * ARC.from[1] +
      2 * u * t.value * ARC.pull[1] +
      t.value * t.value * ARC.to[1] +
      (REST[1] - ARC.to[1]) * t.value
    return { cx: x, cy: y + squash.value * 1.2, rx: 7.5 + squash.value * 1.3, ry: 7.5 - squash.value * 1.6 }
  })
  return (
    <Svg width={size} height={size} viewBox="0.5 3.5 64 64">
      <AnimatedArc
        animatedProps={arc}
        d="M7 53Q25-9 51 39"
        fill="none"
        stroke={color.chalk}
        strokeDasharray={[ARC_LENGTH, ARC_LENGTH]}
        strokeLinecap="round"
        strokeWidth={5}
      />
      <AnimatedBall animatedProps={ball} fill={dot} />
    </Svg>
  )
}

/** Solana's mark: three slanted bars in its own gradient. */
export function SolanaMark({ size = 14 }: { size?: number }) {
  const gradId = useId()
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id={gradId} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
          <Stop stopColor={color.solA} />
          <Stop offset="1" stopColor={color.solB} />
        </LinearGradient>
      </Defs>
      <G fill={`url(#${gradId})`} transform="translate(-.35 .4)">
        <Path d="M6.2 15.6a.7.7 0 0 1 .5-.2h15c.3 0 .5.4.3.6l-3 3a.7.7 0 0 1-.5.2h-15c-.3 0-.5-.4-.3-.6l3-3Z" />
        <Path d="M6.2 4.2a.7.7 0 0 1 .5-.2h15c.3 0 .5.4.3.6l-3 3a.7.7 0 0 1-.5.2h-15c-.3 0-.5-.4-.3-.6l3-3Z" />
        <Path d="M18.5 9.9a.7.7 0 0 0-.5-.2H3c-.3 0-.5.4-.3.6l3 3c.1.1.3.2.5.2h15c.3 0 .5-.4.3-.6l-3-3Z" />
      </G>
    </Svg>
  )
}
