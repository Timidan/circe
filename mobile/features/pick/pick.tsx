import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { ComponentRef, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { Icon, IconName } from '@/components/icons'
import { Pop, Press, Rise } from '@/components/motion'
import { Screen } from '@/components/shell'
import { Button, Coin, Countdown, Disclaimer, MovePill, Segments, Spark } from '@/components/ui'
import { onSolana, SLOT_SHORT } from '@/features/lists/week-lists'
import { api, Asset, Chip, List, OpenRound, OwnSquad, Player, Slot } from '@/lib/api'
import { pointsRange, usd } from '@/lib/format'
import { useHoldings, useOpenRound, useTrending } from '@/lib/queries'
import { color, type } from '@/lib/theme'

// Picking as a market app would do it: one step on screen at a time. A step for each list, then captain and backup,
// then the review and save. The five sit in a dock above the tab bar, always in reach, and the white button under
// them is always the next step. The web app's picker (src/components/picker.tsx), as native views.

const DOCK: Record<Slot, string> = { blue: 'Blue chip', gold: 'Gold', new: 'New', sol: 'Solana', stock: 'Stock' }
type SortMode = 'rank' | 'up' | 'down' | 'day'
const SORTS: { id: SortMode; label: string }[] = [
  { id: 'rank', label: 'List order' },
  { id: 'day', label: 'Today' },
  { id: 'up', label: '7d gainers' },
  { id: 'down', label: '7d dip' },
]

function sortAssets(assets: Asset[], mode: SortMode): Asset[] {
  if (mode === 'rank') return assets
  const of = (a: Asset) => (mode === 'day' ? a.change_24h : a.change_7d) ?? null
  const dir = mode === 'down' ? 1 : -1
  return [...assets].sort((a, b) => {
    const x = of(a)
    const y = of(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (x - y) * dir
  })
}
const BOOSTS: { id: Chip | ''; icon: IconName | null; name: string; does: string }[] = [
  { does: 'Keep them for later', icon: null, id: '', name: 'No boost' },
  { does: 'Your captain scores triple, not double', icon: 'triple', id: 'triple', name: 'Captain ×3' },
  { does: 'Your worst pick scores at least 5.5', icon: 'shield', id: 'shield', name: 'Safety net' },
]

/** The mark of a choice: an empty ring, or violet with a tick once chosen. */
function Radio({ on }: { on: boolean }) {
  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: on ? color.volt : 'transparent',
        borderColor: on ? color.volt : color.edge,
        borderRadius: 12,
        borderWidth: 2,
        height: 24,
        justifyContent: 'center',
        width: 24,
      }}
    >
      {on ? <Icon name="check" size={14} tone={color.ink} /> : null}
    </View>
  )
}

/** Choose the captain, or the backup, from the five. Each pick keeps its own column, so the two rows line up. */
function Roles({
  lists,
  all,
  picks,
  selected,
  onPick,
  tone,
  label,
}: {
  lists: List[]
  all: List[]
  picks: Partial<Record<Slot, string>>
  selected: Slot | null
  onPick: (slot: Slot) => void
  tone: 'captain' | 'vice'
  label: string
}) {
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', gap: 4, marginTop: 16 }}
    >
      {all.map((l) => {
        const a = l.assets.find((x) => x.key === picks[l.slot])
        const on = selected === l.slot
        // The captain's own place stays empty in the backup row.
        if (!lists.includes(l)) return <View key={l.slot} style={{ flex: 1 }} />
        return (
          <Pressable
            key={l.slot}
            accessibilityLabel={a?.name}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(l.slot)}
            style={{
              alignItems: 'center',
              backgroundColor: on
                ? tone === 'captain'
                  ? 'rgba(169,123,255,0.15)'
                  : 'rgba(255,255,255,0.1)'
                : 'transparent',
              borderRadius: 14,
              flex: 1,
              gap: 6,
              paddingVertical: 10,
            }}
          >
            {on ? (
              <Pop key={tone}>
                <Coin src={a?.image} name={a?.name ?? l.slot} size={44} ring={tone} solana={onSolana(l.slot)} />
              </Pop>
            ) : (
              <Coin src={a?.image} name={a?.name ?? l.slot} size={44} solana={onSolana(l.slot)} />
            )}
            <Text numberOfLines={1} style={type.mono(12, '500', on ? color.chalk : color.soft)}>
              ${a?.symbol}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function Picker({ week, squad, player }: { week: OpenRound; squad: OwnSquad | null; player: Player | null }) {
  const inPlay = week.lists.filter((l) => l.assets.length)
  const ROLES = inPlay.length
  const FINISH = inPlay.length + 1
  const firstGap = (p: Partial<Record<Slot, string>>) => inPlay.findIndex((l) => !p[l.slot])
  const [picks, setPicks] = useState<Partial<Record<Slot, string>>>(squad?.picks ?? {})
  const [captain, setCaptain] = useState<Slot | null>(squad?.captain ?? null)
  const [vice, setVice] = useState<Slot | null>(squad?.vice ?? null)
  const [chip, setChip] = useState<Chip | ''>(squad?.chip ?? '')
  const [step, setStep] = useState(() => {
    const gap = firstGap(squad?.picks ?? {})
    return gap >= 0 ? gap : squad?.captain ? FINISH : ROLES
  })
  const [hint, setHint] = useState('')
  const [rule, setRule] = useState(false)
  const [sort, setSort] = useState<SortMode>('rank')
  const [nickname, setNickname] = useState('')
  const [guess, setGuess] = useState(squad?.guess == null ? '' : String(squad.guess))
  const [extras, setExtras] = useState(!!squad?.chip || squad?.guess != null)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const queryClient = useQueryClient()
  // From Coingecko: what this player's own wallet already holds, and what is trending now.
  const held = useHoldings(!!player?.wallet).data
  const trend = useTrending().data

  const list = inPlay[step] as List | undefined
  const orderedAssets = list ? sortAssets(list.assets, sort) : []
  const pick = (l: List) => l.assets.find((x) => x.key === picks[l.slot])
  const roleOf = (s: Slot) => (captain === s ? 'captain' : vice === s ? 'vice' : undefined)
  // All picked and a captain named: only the review is left.
  const complete = firstGap(picks) < 0 && !!captain
  const chipsLeft = week.me?.chips ?? { shield: 1, triple: 1 }
  // The coin whose weekly move settles level scores: the largest one, first on the blue-chip list.
  const tieBreak = week.lists.find((l) => l.slot === 'blue')?.assets[0]?.name

  const parseGuess = (raw: string): number | undefined | 'invalid' => {
    const clean = raw.trim().replace(',', '.')
    if (!clean) return undefined
    const n = Number(clean)
    if (!Number.isFinite(n) || n < -100 || n > 1000) return 'invalid'
    return n
  }

  const save = useMutation({
    mutationFn: (parsedGuess: number | undefined) =>
      api('/api/squad', {
        captain,
        chip: chip || undefined,
        guess: parsedGuess,
        nickname: player ? undefined : nickname.trim(),
        picks,
        round: week.round.id,
        vice: vice ?? undefined,
      }),
    onSuccess: async () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      await queryClient.invalidateQueries()
      router.navigate('/')
    },
  })

  function go(to: number) {
    setHint('')
    setRule(false)
    setSort('rank')
    setStep(to)
    scroll.current?.scrollTo({ animated: false, y: 0 })
  }
  function choose(slot: Slot, key: string) {
    void Haptics.selectionAsync()
    const next = { ...picks, [slot]: key }
    setPicks(next)
    // On to the next list still empty, or to the captain once all are in.
    const gap = firstGap(next)
    go(gap >= 0 ? gap : captain ? FINISH : ROLES)
  }
  function makeCaptain(slot: Slot) {
    void Haptics.selectionAsync()
    if (vice === slot) setVice(captain)
    setCaptain(slot)
  }
  function next() {
    // Everything chosen already: this was a look back at one list, so return to the review.
    if (list && complete) return go(FINISH)
    const gap = firstGap(picks)
    go(step < ROLES - 1 ? step + 1 : gap >= 0 && step < ROLES ? gap : step + 1)
  }
  function submit() {
    const gap = firstGap(picks)
    // Pressed early: say what is missing and go to the first gap.
    if (gap >= 0 || !captain) {
      go(gap >= 0 ? gap : ROLES)
      return setHint(gap >= 0 ? `Pick your ${inPlay[gap].title.toLowerCase()} first.` : 'Choose a captain first.')
    }
    if (!player && nickname.trim().length < 2) return setHint('Type a nickname of 2 letters or more.')
    const parsedGuess = parseGuess(guess)
    if (parsedGuess === 'invalid') {
      setExtras(true)
      return setHint('Give the tie-break guess as a number between -100 and 1000.')
    }
    setHint('')
    save.mutate(parsedGuess)
  }

  const nextLabel =
    list && complete
      ? 'Back to review'
      : step < ROLES - 1
        ? `Next: ${SLOT_SHORT[inPlay[step + 1].slot]}`
        : step === ROLES - 1
          ? 'Next: captain'
          : 'Next: review'
  // The button only offers a step you can take: a list needs its pick first, the captain step needs a captain.
  const ready = list ? !!picks[list.slot] : step === ROLES ? !!captain : true
  const range = list ? pointsRange(list.assets.length) : null
  const problem = hint || (save.isError ? save.error.message : '')

  return (
    <Screen
      scrollRef={scroll}
      foot={
        <View>
          {problem ? (
            <Text
              accessibilityRole="alert"
              style={[type.sans(15, '500', color.down), { marginBottom: 8, textAlign: 'center' }]}
            >
              {problem}
            </Text>
          ) : null}
          {/* The five, always in reach: a place for each list, a lighter block on the one you are choosing from. */}
          <View
            accessibilityLabel="Your five lists"
            accessibilityRole="tablist"
            style={{ backgroundColor: color.track, borderRadius: 14, flexDirection: 'row', gap: 2, padding: 4 }}
          >
            {inPlay.map((l, i) => {
              const a = pick(l)
              const role = roleOf(l.slot)
              return (
                <Pressable
                  key={l.slot}
                  accessibilityLabel={
                    a ? `${l.title}: ${a.name}${role === 'captain' ? ', captain' : ''}` : `${l.title}: not picked`
                  }
                  accessibilityRole="tab"
                  accessibilityState={{ selected: step === i }}
                  // On the captain step a coin here makes it captain, as the button under it asks.
                  onPress={() => (step === ROLES && a ? makeCaptain(l.slot) : go(i))}
                  style={{
                    alignItems: 'center',
                    backgroundColor: step === i ? 'rgba(255,255,255,0.16)' : 'transparent',
                    borderRadius: 10,
                    flex: 1,
                    gap: 2,
                    height: 56,
                    justifyContent: 'center',
                    paddingHorizontal: 2,
                  }}
                >
                  {a ? (
                    // Keyed by the pick, so a place pops each time it is filled or changed.
                    <Pop key={a.key}>
                      <Coin src={a.image} name={a.name} size={26} ring={role} />
                    </Pop>
                  ) : (
                    <View
                      style={{
                        borderColor: color.edge,
                        borderRadius: 13,
                        borderStyle: 'dashed',
                        borderWidth: 1,
                        height: 26,
                        width: 26,
                      }}
                    />
                  )}
                  <Text
                    numberOfLines={1}
                    style={a ? type.mono(12, '500') : type.sans(12, '400', step === i ? color.chalk : color.soft)}
                  >
                    {a ? `$${a.symbol}` : DOCK[l.slot]}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          {step === FINISH ? (
            <Button
              disabled={save.isPending}
              title={save.isPending ? 'Saving' : squad ? 'Save changes' : `Join week ${week.round.id}`}
              onPress={submit}
              style={{ marginTop: 8 }}
            />
          ) : ready ? (
            <Button title={nextLabel} onPress={next} style={{ marginTop: 8 }} />
          ) : step === ROLES ? (
            // Never a dead end after the fifth pick: the button stays, saying what it waits for.
            <Button disabled title="Tap a coin to choose your captain" onPress={next} style={{ marginTop: 8 }} />
          ) : null}
        </View>
      }
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 48 }}>
        <Pressable
          accessibilityLabel={step > 0 ? 'Back' : 'Back to this week'}
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => (step > 0 ? go(step - 1) : router.navigate('/'))}
          style={{ height: 44, justifyContent: 'center', marginLeft: -8, width: 44 }}
        >
          <Icon name="left" size={24} />
        </Pressable>
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 6 }}>
          <Text style={type.sans(15, '400', color.soft)}>Closes in</Text>
          <Countdown until={week.round.deadline} style={type.mono(15, '400', color.soft)} />
        </View>
      </View>

      {list && range ? (
        <Rise key={list.slot} style={{ marginTop: 12 }}>
          <Text style={type.display(40)}>{list.title}</Text>
          {/* What a pick is a call on, before the charts of the week just gone can suggest otherwise. */}
          <Text style={[type.sans(17, '500'), { marginTop: 6 }]}>Which will rise most next week?</Text>
          <Text style={type.sans(15, '400', color.soft)}>
            <Text style={{ color: color.chalk }}>
              Pick {step + 1} of {inPlay.length}
            </Text>{' '}
            · 1st scores {range.first} · last {range.last}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: rule }}
            onPress={() => setRule(!rule)}
            style={{ alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 4, minHeight: 44 }}
          >
            <Text style={type.sans(14, '500', color.volt)}>How this list is made</Text>
            <Icon name={rule ? 'up' : 'down'} size={15} tone={color.volt} />
          </Pressable>
          {rule ? (
            <Text style={[type.sans(14, '400', color.soft), { lineHeight: 20, paddingBottom: 8 }]}>{list.rule}</Text>
          ) : null}
          <View style={{ marginBottom: 10, marginTop: 4 }}>
            <Segments label="Sort list" tabs={SORTS} chosen={sort} onChoose={setSort} />
          </View>
          <Text style={[type.small, { paddingBottom: 8, textAlign: 'right' }]}>
            Price · {sort === 'day' ? 'last 24 hours' : 'last 7 days'}
          </Text>
          <View accessibilityLabel={list.title} accessibilityRole="radiogroup" style={{ marginHorizontal: -16 }}>
            {orderedAssets.map((a) => {
              const on = picks[list.slot] === a.key
              return (
                <Pressable
                  key={a.key}
                  accessibilityLabel={a.name}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => choose(list.slot, a.key)}
                  style={({ pressed }) => ({
                    backgroundColor: on ? 'rgba(169,123,255,0.1)' : pressed ? color.raised : 'transparent',
                    borderTopColor: color.line,
                    borderTopWidth: 1,
                    minHeight: 68,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                  })}
                >
                  <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
                    <Radio on={on} />
                    <Coin src={a.image} name={a.name} size={36} solana={onSolana(list.slot)} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={type.mono(15, '500')}>
                        ${a.symbol}
                      </Text>
                      <Text numberOfLines={1} style={type.small}>
                        {a.name}
                        {held?.has(a.key) ? <Text style={{ color: color.volt }}> · In your wallet</Text> : null}
                        {trend?.[a.key] ? <Text style={{ color: color.chalk }}> · Trending</Text> : null}
                      </Text>
                    </View>
                    {a.spark ? <Spark values={a.spark} width={44} height={22} /> : null}
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      {a.price != null ? (
                        <Text numberOfLines={1} style={type.mono(13, '500')}>
                          {usd(a.price)}
                        </Text>
                      ) : null}
                      <MovePill small value={sort === 'day' ? a.change_24h : a.change_7d} />
                    </View>
                    <Pressable
                      accessibilityLabel={`Details for ${a.name}`}
                      accessibilityRole="button"
                      hitSlop={{ bottom: 6, left: 6, right: 8, top: 6 }}
                      onPress={() =>
                        router.navigate({ pathname: '/asset', params: { key: a.key, round: week.round.id } })
                      }
                      style={{ alignItems: 'center', height: 36, justifyContent: 'center', marginRight: -6, width: 32 }}
                    >
                      <Icon name="info" size={18} tone={color.soft} />
                    </Pressable>
                  </View>
                  {/* Its own line under the row, lined up with the symbol. */}
                  {a.note ? (
                    <Text style={[type.small, { lineHeight: 18, marginTop: 4, paddingLeft: 80 }]}>{a.note}</Text>
                  ) : null}
                </Pressable>
              )
            })}
          </View>
          {/* Prices, moves and notes on this list are Coingecko's: credited here, where they are shown. */}
          <View
            style={{
              borderTopColor: color.line,
              borderTopWidth: 1,
              marginHorizontal: -16,
              paddingHorizontal: 16,
              paddingTop: 16,
            }}
          >
            <Disclaimer />
          </View>
          {inPlay.length < week.lists.length && step === 0 ? (
            <Text style={[type.small, { marginTop: 12 }]}>
              {week.lists
                .filter((l) => !l.assets.length)
                .map((l) => l.title)
                .join(' and ')}{' '}
              {week.lists.length - inPlay.length === 1 ? 'is' : 'are'} out this week. Everyone picks {inPlay.length}.
            </Text>
          ) : null}
        </Rise>
      ) : null}

      {step === ROLES ? (
        <Rise style={{ marginTop: 12 }}>
          <Text style={type.display(40)}>Captain</Text>
          <Text style={[type.sans(15, '400', color.soft), { marginTop: 6 }]}>
            Tap one of your five.{' '}
            {chip === 'triple' ? 'Your captain scores ×3 this week.' : 'Your captain scores double.'}
          </Text>
          <Roles
            label="Captain"
            lists={inPlay}
            all={inPlay}
            picks={picks}
            selected={captain}
            onPick={makeCaptain}
            tone="captain"
          />
          {captain ? (
            <>
              <Text style={[type.sans(22, '500'), { marginTop: 32 }]}>Backup captain</Text>
              <Text style={[type.sans(15, '400', color.soft), { marginTop: 4 }]}>
                Optional. Scores double instead if your captain has no price.
              </Text>
              <Roles
                label="Backup captain"
                lists={inPlay.filter((l) => l.slot !== captain)}
                all={inPlay}
                picks={picks}
                selected={vice}
                onPick={(s) => setVice(vice === s ? null : s)}
                tone="vice"
              />
            </>
          ) : null}
        </Rise>
      ) : null}

      {step === FINISH ? (
        <Rise style={{ marginTop: 12 }}>
          <Text style={type.display(40)}>Review</Text>
          <Text style={[type.sans(15, '400', color.soft), { lineHeight: 21, marginTop: 6 }]}>
            Your five play week {week.round.id} on the public table, against everyone. Picks show when they close.
          </Text>
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 20 }}>
            {inPlay.map((l) => {
              const a = pick(l)
              const role = roleOf(l.slot)
              return (
                <Press
                  key={l.slot}
                  accessibilityLabel={
                    a ? `${a.name}${role === 'captain' ? ', captain' : role === 'vice' ? ', backup' : ''}` : l.title
                  }
                  accessibilityRole="button"
                  disabled={!a}
                  onPress={() => {
                    if (a) router.navigate({ pathname: '/asset', params: { key: a.key, round: week.round.id } })
                  }}
                  style={{ alignItems: 'center', flex: 1, gap: 6, minHeight: 44, minWidth: 0 }}
                >
                  <View>
                    <Coin src={a?.image} name={a?.name ?? l.slot} size={46} ring={role} solana={onSolana(l.slot)} />
                    {role === 'captain' ? (
                      <View
                        style={{
                          backgroundColor: color.volt,
                          borderRadius: 6,
                          paddingHorizontal: 4,
                          position: 'absolute',
                          right: -6,
                          top: -4,
                        }}
                      >
                        <Text style={[type.sans(12, '600', color.ink), { lineHeight: 16 }]}>
                          {chip === 'triple' ? '×3' : '×2'}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={type.mono(11, '500')}>
                    ${a?.symbol}
                  </Text>
                  {/* The role in words under the coin. */}
                  <Text
                    numberOfLines={1}
                    style={type.sans(
                      12,
                      role === 'captain' ? '500' : '400',
                      role === 'captain' ? color.volt : color.soft,
                    )}
                  >
                    {role === 'captain' ? 'Captain' : role === 'vice' ? 'Backup' : ' '}
                  </Text>
                </Press>
              )
            })}
          </View>

          {/* The one thing a new player must give comes first, in sight of the save button. */}
          {!player ? (
            <View style={{ marginTop: 28 }}>
              <Text style={type.sans(22, '500')}>Your nickname</Text>
              <Text style={[type.sans(15, '400', color.soft), { marginTop: 4 }]}>
                Shown on the public table. No account needed.
              </Text>
              <TextInput
                underlineColorAndroid="transparent"
                accessibilityLabel="Your nickname"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={20}
                onChangeText={setNickname}
                style={[
                  type.body,
                  {
                    backgroundColor: 'transparent',
                    borderColor: color.edge,
                    borderRadius: 12,
                    borderWidth: 1,
                    height: 48,
                    marginTop: 12,
                    paddingHorizontal: 12,
                  },
                ]}
                value={nickname}
              />
            </View>
          ) : null}

          {/* Optional choices fold away, with what is chosen still in view. */}
          <View style={{ borderBottomWidth: 1, borderColor: color.line, borderTopWidth: 1, marginTop: 28 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: extras }}
              onPress={() => setExtras(!extras)}
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: 12,
                justifyContent: 'space-between',
                minHeight: 56,
              }}
            >
              <Text style={type.sans(16, '500')}>Boost and tie-break</Text>
              <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 6 }}>
                <Text numberOfLines={1} style={[type.sans(14, '400', color.soft), { flexShrink: 1 }]}>
                  {BOOSTS.find((b) => b.id === chip)?.name}
                  {guess.trim() ? ` · ${guess.trim()}%` : ''}
                </Text>
                <Icon name={extras ? 'up' : 'down'} size={16} tone={color.soft} />
              </View>
            </Pressable>
            {extras ? (
              <View style={{ paddingBottom: 16 }}>
                <Text style={[type.sans(15, '400', color.soft), { lineHeight: 21 }]}>
                  Optional. Each boost once a season. The top score in one of your leagues in a week wins Captain ×3
                  back.
                </Text>
                <View
                  accessibilityLabel="Boost"
                  accessibilityRole="radiogroup"
                  style={{ marginHorizontal: -16, marginTop: 8 }}
                >
                  {BOOSTS.map((b) => {
                    const out = b.id !== '' && chipsLeft[b.id] < 1 && squad?.chip !== b.id
                    const on = chip === b.id
                    return (
                      <Pressable
                        key={b.id || 'none'}
                        accessibilityRole="radio"
                        accessibilityState={{ disabled: out, selected: on }}
                        disabled={out}
                        onPress={() => setChip(b.id)}
                        style={{
                          alignItems: 'center',
                          backgroundColor: on ? 'rgba(169,123,255,0.1)' : 'transparent',
                          borderTopColor: color.line,
                          borderTopWidth: 1,
                          flexDirection: 'row',
                          gap: 12,
                          minHeight: 64,
                          opacity: out ? 0.4 : 1,
                          paddingHorizontal: 16,
                        }}
                      >
                        {b.icon ? (
                          <Icon name={b.icon} size={24} tone={on ? color.volt : color.soft} />
                        ) : (
                          <View style={{ width: 24 }} />
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={type.sans(16, '500')}>{b.name}</Text>
                          <Text style={type.small}>{out ? 'Used this season' : b.does}</Text>
                        </View>
                        <Radio on={on} />
                      </Pressable>
                    )
                  })}
                </View>
                {tieBreak ? (
                  <View style={{ marginTop: 20 }}>
                    <Text style={type.sans(16, '500')}>Guess {tieBreak}&apos;s weekly move</Text>
                    <Text style={[type.sans(14, '400', color.soft), { marginTop: 4 }]}>
                      The closest guess wins a tie.
                    </Text>
                    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      <TextInput
                        underlineColorAndroid="transparent"
                        accessibilityLabel={`Guess ${tieBreak}'s weekly move, in percent`}
                        keyboardType="numbers-and-punctuation"
                        onChangeText={setGuess}
                        placeholder="2.5"
                        placeholderTextColor="rgba(155,155,155,0.6)"
                        style={[
                          type.mono(16),
                          {
                            backgroundColor: 'transparent',
                            borderColor: color.edge,
                            borderRadius: 12,
                            borderWidth: 1,
                            height: 48,
                            paddingHorizontal: 12,
                            width: 120,
                          },
                        ]}
                        value={guess}
                      />
                      <Text style={type.sans(18, '500')}>%</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </Rise>
      ) : null}
    </Screen>
  )
}

export function PickScreen() {
  const round = useOpenRound()
  const week = round.data
  if (!week)
    return (
      <Screen onRefresh={() => void round.refetch()} refreshing={round.isRefetching}>
        {round.isError ? (
          <View style={{ gap: 16, marginTop: 32 }}>
            <Text accessibilityRole="alert" style={type.body}>
              {round.error.message}
            </Text>
            <Button kind="secondary" title="Try again" onPress={() => void round.refetch()} />
          </View>
        ) : (
          <Text style={[type.sans(15, '400', color.soft), { marginTop: 32 }]}>Loading this week&apos;s lists</Text>
        )}
      </Screen>
    )
  if (!week.lists.some((l) => l.assets.length))
    return (
      <Screen onRefresh={() => void round.refetch()} refreshing={round.isRefetching}>
        <View style={{ gap: 16, marginTop: 32 }}>
          <Text style={type.sans(15, '400', color.soft)}>Lists being prepared. Pull down to check again.</Text>
          <Button kind="secondary" title="Check again" onPress={() => void round.refetch()} />
        </View>
      </Screen>
    )
  // Keyed by the week and the saved squad, so a new week or a save made elsewhere starts the steps from what is saved.
  return (
    <Picker
      key={`${week.round.id}:${week.me?.squad?.updated_at ?? 0}`}
      week={week}
      squad={week.me?.squad ?? null}
      player={week.me?.player ?? null}
    />
  )
}
