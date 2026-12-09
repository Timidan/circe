import { router } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { ComponentRef, ReactNode, RefObject, useEffect, useId } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { Icon, IconName, Mark, SolanaMark } from '@/components/icons'
import { ease, Press } from '@/components/motion'
import { useWallet } from '@/components/wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { useMe } from '@/lib/queries'
import { useSkrName } from '@/lib/seeker'
import { color, gutter, type } from '@/lib/theme'

// What every screen shares: the top bar, the page column and the tab bar. The web app's phone layout, as native views.

/** A wallet's avatar: two colours and an angle drawn from the address, so the same wallet always looks the same. */
export function WalletAvatar({ address, size = 28 }: { address: string; size?: number }) {
  const gradId = useId()
  let h = 0
  for (const ch of address) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const a = h % 360
  const b = (a + 60 + ((h >>> 9) % 120)) % 360
  const angle = (((h >>> 17) % 360) * Math.PI) / 180
  return (
    <Svg width={size} height={size} viewBox="0 0 2 2">
      <Defs>
        <LinearGradient
          id={gradId}
          gradientUnits="userSpaceOnUse"
          x1={1 - Math.cos(angle)}
          y1={1 - Math.sin(angle)}
          x2={1 + Math.cos(angle)}
          y2={1 + Math.sin(angle)}
        >
          <Stop stopColor={`hsl(${a}, 70%, 62%)`} />
          <Stop offset="1" stopColor={`hsl(${b}, 65%, 45%)`} />
        </LinearGradient>
      </Defs>
      <Rect width="2" height="2" rx="1" fill={`url(#${gradId})`} />
    </Svg>
  )
}

/** The brand, the network the weeks are sealed on, and who this phone is: a player, a connected wallet, or the way in. */
export function TopBar() {
  const { address: connected } = useWallet()
  const me = useMe().data?.player
  const address = me?.wallet ?? connected
  const skr = useSkrName(address ?? undefined)
  const name = me?.nickname ?? skr ?? (address ? `${address.slice(0, 4)}…${address.slice(-4)}` : null)
  const showAvatar = !!(name && address)
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, height: 64, justifyContent: 'space-between' }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 0, gap: 8 }}>
        <Mark size={28} fly />
        <Text style={[type.sans(22, '600'), { letterSpacing: -0.8 }]}>circe</Text>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6, marginLeft: 4 }}>
          <SolanaMark size={13} />
          <Text style={type.small}>{AppConfig.sealNetwork}</Text>
        </View>
      </View>
      <Press
        accessibilityLabel={name ? `You, ${name}` : 'Connect wallet'}
        accessibilityRole="button"
        // With nobody signed in the pill is the way in: it opens the wallet at once, and the You tab shows the outcome.
        onPress={() =>
          name ? router.navigate('/me') : router.navigate({ pathname: '/me', params: { connect: String(Date.now()) } })
        }
        style={{
          alignItems: 'center',
          backgroundColor: color.raised,
          borderRadius: 999,
          flexDirection: 'row',
          flexShrink: 1,
          gap: 8,
          height: 44,
          minWidth: 0,
          paddingLeft: showAvatar ? 8 : 16,
          paddingRight: 16,
        }}
      >
        {showAvatar ? <WalletAvatar address={address} size={28} /> : null}
        <Text numberOfLines={1} style={[type.sans(15, '500'), { flexShrink: 1, maxWidth: 120 }]}>
          {name ?? 'Connect wallet'}
        </Text>
      </Press>
    </View>
  )
}

/** A screen: black to the edges, the top bar, then the page's own column inside the gutter. Pull down to refresh. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  foot,
  scrollRef,
  stack,
  onBack,
}: {
  children: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  /** A screen pushed over the tabs: with no tab bar under it, it keeps clear of the phone's own gesture bar. */
  stack?: boolean
  /** When set on a stack screen, renders a compact native back header instead of repeating the brand bar. */
  onBack?: () => void
  /** For a screen that changes step in place and must return to its top. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>
  /** Pinned above the tab bar: the one next step, always in reach. */
  foot?: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <View
      style={{
        backgroundColor: color.night,
        flex: 1,
        paddingBottom: stack ? insets.bottom : 0,
        paddingTop: insets.top,
      }}
    >
      <ScrollView
        ref={scrollRef}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32, paddingHorizontal: gutter }}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              colors={[color.volt]}
              onRefresh={onRefresh}
              progressBackgroundColor={color.raised}
              refreshing={!!refreshing}
            />
          ) : undefined
        }
      >
        {stack && onBack ? (
          <View style={{ alignItems: 'center', flexDirection: 'row', height: 52 }}>
            <Pressable
              accessibilityLabel="Back"
              accessibilityRole="button"
              hitSlop={8}
              onPress={onBack}
              style={{ height: 44, justifyContent: 'center', marginLeft: -8, width: 44 }}
            >
              <Icon name="left" size={24} />
            </Pressable>
          </View>
        ) : (
          <TopBar />
        )}
        {children}
      </ScrollView>
      {foot ? (
        <View
          style={{
            borderTopColor: color.line,
            borderTopWidth: 1,
            paddingBottom: 8,
            paddingHorizontal: gutter,
            paddingTop: 8,
          }}
        >
          {foot}
        </View>
      ) : null}
    </View>
  )
}

const TABS: Record<string, { icon: IconName; label: string }> = {
  index: { icon: 'week', label: 'This week' },
  leagues: { icon: 'leagues', label: 'Leagues' },
  me: { icon: 'you', label: 'You' },
  pick: { icon: 'pick', label: 'Pick' },
}

/** A tab's icon: outline when you are elsewhere, filled when you are there. Both stay in place and cross-fade, so the
 *  change reads as the same icon lighting up. */
function TabIcon({ name, on }: { name: IconName; on: boolean }) {
  const reduced = useReducedMotion()
  const lit = useSharedValue(on ? 1 : 0)
  useEffect(() => {
    lit.value = reduced ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 260, easing: ease })
  }, [lit, on, reduced])
  const outline = useAnimatedStyle(() => ({ opacity: 1 - lit.value, transform: [{ scale: 1 - lit.value * 0.4 }] }))
  const filled = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.6 + lit.value * 0.4 }] }))
  return (
    <View style={{ height: 26, width: 26 }}>
      <Animated.View style={[{ position: 'absolute' }, outline]}>
        <Icon name={name} size={26} tone="#7a7a7a" />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute' }, filled]}>
        <Icon name={name} size={26} tone={color.chalk} filled />
      </Animated.View>
    </View>
  )
}

/**
 * The tab bar of a market app: icons on black. Where you are is said by shape and colour: the icon you are on is
 * filled and white, the others are outlines in grey. Each tab keeps its name for a screen reader.
 */
export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View
      style={{
        backgroundColor: color.night,
        borderTopColor: color.line,
        borderTopWidth: 1,
        flexDirection: 'row',
        paddingBottom: insets.bottom,
      }}
    >
      {state.routes.map((route, i) => {
        const tab = TABS[route.name]
        if (!tab) return null
        const on = state.index === i
        return (
          <Press
            key={route.key}
            accessibilityLabel={tab.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            depth={0.1}
            onPress={() => navigateToTab(route.key)}
            style={{ alignItems: 'center', flex: 1, height: 64, justifyContent: 'center' }}
          >
            <TabIcon name={tab.icon} on={on} />
          </Press>
        )
      })}
    </View>
  )
}
