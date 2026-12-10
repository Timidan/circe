import Clipboard from '@react-native-clipboard/clipboard'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, Text, TextInput, View } from 'react-native'
import { Icon, SolanaMark } from '@/components/icons'
import { Press } from '@/components/motion'
import { useWallet } from '@/components/wallet-provider'
import { Screen, WalletAvatar } from '@/components/shell'
import { Button } from '@/components/ui'
import { api, Chip, explorerUrl, Trophy } from '@/lib/api'
import { short } from '@/lib/format'
import { useMe, useOpenRound } from '@/lib/queries'
import { useReminders } from '@/lib/reminders'
import { useGenesisToken, useSkrName } from '@/lib/seeker'
import { color, type } from '@/lib/theme'
import { startPhantom } from '@/lib/phantom'
import { walletSignIn, WalletStep } from '@/lib/wallet'

/** What a finished sign-in did, in the player's words. */
const DONE: Record<WalletStep['done'], (nickname: string) => string> = {
  checked: () => 'Signature checked on this phone',
  linked: (n) => `Linked to ${n}`,
  ready: () => 'Connected. It becomes your wallet when you save your first five',
  'signed-in': (n) => `Signed in as ${n}`,
}

/** A wallet adapter failure, in the player's words. The codes are the adapter's own. */
function failure(e: unknown): string {
  const code = (e as { code?: string | number } | null)?.code
  const text = e instanceof Error ? e.message : String(e)
  if (code === 'ERROR_WALLET_NOT_FOUND')
    return 'No Solana wallet app on this phone answered. Install Phantom or Solflare, then try again.'
  if (code === -1 || /declin|reject|cancel|denied/i.test(text))
    return 'You closed the request in your wallet. Nothing was signed.'
  if (code === 'ERROR_SESSION_TIMEOUT' || code === 'ERROR_SESSION_CLOSED' || code === 'ERROR_ASSOCIATION_CANCELLED')
    return 'The wallet stopped before signing. Open it, unlock it, then try again.'
  return text || 'The wallet did not answer. Try again.'
}

/** The wallet: connect and sign in with one approval in the wallet app, or see which wallet this phone holds. */
function Wallet() {
  const { address, disconnect, signIn } = useWallet()
  const account = address ? { address } : undefined
  const player = useMe().data?.player
  const skr = useSkrName(account?.address)
  const genesis = useGenesisToken(account?.address)
  const queryClient = useQueryClient()
  const [step, setStep] = useState<WalletStep | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function connect() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setStep(await walletSignIn(signIn))
      await queryClient.invalidateQueries()
    } catch (e) {
      setError(failure(e))
    } finally {
      setBusy(false)
    }
  }

  // Phantom's own links: the answer comes back on circe://phantom/<step>, not here.
  function phantom() {
    setError(null)
    void startPhantom().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 16, padding: 20 }}>
      <Text style={type.sans(18, '500')}>Wallet</Text>
      {account ? (
        <>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <WalletAvatar address={account.address} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              {/* A Seeker's .skr name reads better than an address; the address stays as the fallback. */}
              <Text numberOfLines={1} style={type.mono(16, '500')}>
                {skr ?? short(account.address, 6, 6)}
              </Text>
              <Text style={[type.small, step || player?.wallet === account.address ? { color: color.up } : null]}>
                {step
                  ? DONE[step.done](step.nickname)
                  : player?.wallet === account.address
                    ? `Linked to ${player.nickname}`
                    : 'Connected, not signed in'}
              </Text>
            </View>
          </View>
          {genesis != null ? (
            <View
              style={{
                alignItems: 'center',
                borderTopColor: color.line,
                borderTopWidth: 1,
                flexDirection: 'row',
                justifyContent: 'space-between',
                minHeight: 48,
              }}
            >
              <Text style={type.sans(15, '400', color.soft)}>Seeker Genesis Token</Text>
              <Text style={type.sans(15, '500', genesis ? color.up : color.soft)}>{genesis ? 'Held' : 'Not held'}</Text>
            </View>
          ) : null}
          {/* Connected earlier but not signed in on this server: one approval links it, with no need to disconnect first. */}
          {!step && player?.wallet !== account.address ? (
            <>
              <Button
                disabled={busy}
                title={busy ? 'Waiting for the wallet' : 'Sign in with this wallet'}
                onPress={() => void connect()}
              />
              <Button kind="secondary" disabled={busy} title="Sign in with Phantom" onPress={phantom} />
            </>
          ) : null}
          <Button
            kind="secondary"
            title="Disconnect"
            onPress={() => {
              setStep(null)
              void disconnect()
            }}
          />
        </>
      ) : (
        <>
          <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22 }]}>
            Sign in with your Solana wallet. Signing is free and sends no transaction.
          </Text>
          <Button
            disabled={busy}
            title={busy ? 'Waiting for the wallet' : 'Connect wallet'}
            onPress={() => void connect()}
          />
          {/* Phantom does not finish a wallet adapter request from an app, so it gets its own links, as on the website. */}
          <Button kind="secondary" disabled={busy} title="Use Phantom" onPress={phantom} />
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={type.sans(15, '400', color.down)}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

/** The player's run and what is left of their two boosts this season. */
function Season({ streak, chips }: { streak: number; chips: Record<Chip, number> }) {
  const rows: [string, string][] = [
    ['Weeks in a row', String(streak)],
    ['Captain ×3', chips.triple ? `${chips.triple} left` : 'Used'],
    ['Safety net', chips.shield ? `${chips.shield} left` : 'Used'],
  ]
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, paddingHorizontal: 20, paddingVertical: 8 }}>
      {rows.map(([name, value], i) => (
        <View
          key={name}
          style={{
            alignItems: 'center',
            borderTopColor: color.line,
            borderTopWidth: i ? 1 : 0,
            flexDirection: 'row',
            justifyContent: 'space-between',
            minHeight: 52,
          }}
        >
          <Text style={type.sans(16, '400')}>{name}</Text>
          <Text style={[type.sans(16, '500'), { fontVariant: ['tabular-nums'] }]}>{value}</Text>
        </View>
      ))}
    </View>
  )
}

/** Local reminders for this phone: deadline alerts and live-week check-ins. */
function Reminders() {
  const { on, set, checkins, setCheckins } = useReminders()
  const round = useOpenRound()
  const [refused, setRefused] = useState(false)
  async function toggleDeadlines() {
    const ok = await set(!on)
    setRefused(!ok)
    if (ok) void round.refetch()
  }
  async function toggleCheckins() {
    const ok = await setCheckins(!checkins)
    setRefused(!ok)
    if (ok) void round.refetch()
  }
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 12, padding: 20 }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={type.sans(18, '500')}>Deadline reminders</Text>
        <Text style={type.sans(15, '500', on ? color.volt : color.soft)}>{on ? 'On' : 'Off'}</Text>
      </View>
      <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22 }]}>
        This phone rings a day before picks close and again two hours before, unless your five are already in.
      </Text>
      <Button kind="secondary" title={on ? 'Turn off' : 'Turn on'} onPress={() => void toggleDeadlines()} />
      <View style={{ borderTopColor: color.line, borderTopWidth: 1, gap: 12, marginTop: 4, paddingTop: 16 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={type.sans(16, '500')}>Live week check-ins</Text>
          <Text style={type.sans(15, '500', checkins ? color.volt : color.soft)}>{checkins ? 'On' : 'Off'}</Text>
        </View>
        <Text style={[type.sans(14, '400', color.soft), { lineHeight: 20 }]}>
          Mid-week and 6 hours before scoring ends, so you can check how your five moved.
        </Text>
        <Button kind="secondary" title={checkins ? 'Turn off' : 'Turn on'} onPress={() => void toggleCheckins()} />
      </View>
      {refused ? (
        <Text accessibilityRole="alert" style={type.sans(15, '500', color.down)}>
          Android is blocking notifications for circe. Allow them in Settings, then try again.
        </Text>
      ) : null}
    </View>
  )
}

/** What a player has won: a week's or a season's top score, across circe or in one league. No money, no prize. */
/** One trophy: what it was for, its points, and minting it to the linked wallet (only on request: it puts the
 *  nickname next to the wallet's address on Solana), or the asset once minted. */
function TrophyRow({ t, first, walletLinked, rpc }: { t: Trophy; first: boolean; walletLinked: boolean; rpc: string }) {
  const queryClient = useQueryClient()
  const mint = useMutation({
    mutationFn: () =>
      api<{ mint: string }>('/api/trophies/mint', { kind: t.kind, league: t.league_id ?? '', round: t.round }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  })
  return (
    <View style={{ borderTopColor: color.line, borderTopWidth: first ? 0 : 1, paddingVertical: 10 }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 44 }}>
        <Icon name="leagues" size={22} tone={color.volt} filled />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={type.sans(16, '500')}>
            {t.kind === 'season' ? 'Season' : `Week ${t.round}`}, top score
          </Text>
          <Text numberOfLines={1} style={type.small}>
            {t.league ?? 'All of circe'}
          </Text>
        </View>
        <Text style={[type.sans(16, '500'), { fontVariant: ['tabular-nums'] }]}>{t.points.toFixed(1)}</Text>
      </View>
      {t.mint ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(explorerUrl(t.mint!, rpc).replace('/tx/', '/address/'))}
          style={{ alignItems: 'center', flexDirection: 'row', gap: 6, marginLeft: 34, minHeight: 36 }}
        >
          <SolanaMark size={13} />
          <Text style={type.small}>Minted to your wallet</Text>
          <Icon name="external" size={14} tone={color.soft} />
        </Pressable>
      ) : t.league_id !== undefined && walletLinked ? (
        <View style={{ marginLeft: 34 }}>
          <Press
            accessibilityRole="button"
            depth={0.02}
            disabled={mint.isPending}
            onPress={() => mint.mutate()}
            style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: 36 }}
          >
            <Text style={type.sans(14, '500', color.volt)}>
              {mint.isPending ? 'Minting on Solana' : 'Mint to wallet'}
            </Text>
          </Press>
          {mint.isError ? (
            <Text accessibilityRole="alert" style={type.sans(13, '400', color.down)}>
              {mint.error.message}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

function Trophies({ trophies, walletLinked }: { trophies: Trophy[]; walletLinked: boolean }) {
  // Trophies are minted where the weeks are sealed: Solana devnet.
  const rpc = 'https://api.devnet.solana.com'
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, paddingHorizontal: 20, paddingVertical: 16 }}>
      <Text style={type.sans(18, '500')}>Trophies</Text>
      {trophies.map((t, i) => (
        <TrophyRow
          key={`${t.kind}-${t.round}-${t.league_id ?? t.league}`}
          t={t}
          first={i === 0}
          walletLinked={walletLinked}
          rpc={rpc}
        />
      ))}
    </View>
  )
}

/**
 * Move to another phone. A player is signed in on one phone at a time: this phone makes a one-use code, the other
 * phone types it, and this one is signed out when it is used. The same field takes a code made elsewhere.
 */
function Transfer({ signedIn }: { signedIn: boolean }) {
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const [copied, setCopied] = useState(false)
  const make = useMutation({ mutationFn: () => api<{ code: string; expires_at: number }>('/api/me/transfer', {}) })
  const claim = useMutation({
    mutationFn: () => api('/api/me/claim', { code: typed.trim() }),
    onSuccess: () => {
      setTyped('')
      return queryClient.invalidateQueries()
    },
  })
  function copyTransfer(code: string) {
    Clipboard.setString(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 12, padding: 20 }}>
      <Text style={type.sans(18, '500')}>Move to another phone</Text>
      {signedIn ? (
        make.data ? (
          <>
            <Text selectable style={[type.mono(28, '500'), { letterSpacing: 2 }]}>
              {make.data.code}
            </Text>
            <Button
              kind="secondary"
              icon={<Icon name={copied ? 'check' : 'copy'} size={18} tone={copied ? color.up : color.chalk} />}
              title={copied ? 'Copied' : 'Copy code'}
              onPress={() => copyTransfer(make.data!.code)}
            />
            <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22 }]}>
              Type this code on the other phone within 15 minutes. It works once, and signs this phone out when it is
              used.
            </Text>
          </>
        ) : (
          <>
            <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22 }]}>
              Get a one-use code here, then type it in circe on the other phone.
            </Text>
            <Button
              kind="secondary"
              disabled={make.isPending}
              title={make.isPending ? 'Making a code' : 'Get a code'}
              onPress={() => make.mutate()}
            />
          </>
        )
      ) : null}
      {make.isError ? (
        <Text accessibilityRole="alert" style={type.sans(15, '500', color.down)}>
          {make.error.message}
        </Text>
      ) : null}
      <Text style={[type.sans(15, '400', color.soft), { marginTop: signedIn ? 8 : 0 }]}>
        {signedIn
          ? 'Or bring a player here with a code from another phone.'
          : 'Already play on another phone? Type its code here.'}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TextInput
          underlineColorAndroid="transparent"
          accessibilityLabel="Code from another phone"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={16}
          onChangeText={(v) => {
            setTyped(v)
            if (claim.isError) claim.reset()
          }}
          placeholder="Code"
          placeholderTextColor="rgba(155,155,155,0.6)"
          style={[
            type.mono(16),
            {
              backgroundColor: 'transparent',
              borderColor: color.edge,
              borderRadius: 12,
              borderWidth: 1,
              flex: 1,
              height: 48,
              paddingHorizontal: 12,
            },
          ]}
          value={typed}
        />
        <Button
          kind="secondary"
          disabled={claim.isPending || typed.trim().length < 4}
          title={claim.isPending ? 'Checking' : 'Use code'}
          onPress={() => claim.mutate()}
        />
      </View>
      {claim.isError ? (
        <Text accessibilityRole="alert" style={type.sans(15, '500', color.down)}>
          {claim.error.message}
        </Text>
      ) : null}
    </View>
  )
}

export function MeScreen() {
  const me = useMe()
  const player = me.data?.player
  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <Text style={[type.display(40), { marginBottom: player ? 4 : 20, marginTop: 12 }]}>
        {player ? player.nickname : 'You'}
      </Text>
      {player ? (
        <Press
          accessibilityRole="link"
          depth={0.02}
          onPress={() => router.navigate(`/player/${encodeURIComponent(player.nickname)}`)}
          style={{ alignItems: 'center', flexDirection: 'row', gap: 4, marginBottom: 12, minHeight: 44 }}
        >
          <Text style={type.sans(15, '500', color.volt)}>Your record, sealed on Solana</Text>
          <Icon name="right" size={16} tone={color.volt} />
        </Press>
      ) : null}
      <View style={{ gap: 16 }}>
        {me.isError ? (
          <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 12, padding: 20 }}>
            <Text accessibilityRole="alert" style={type.body}>
              {me.error.message}
            </Text>
            <Button kind="secondary" title="Try again" onPress={() => void me.refetch()} />
          </View>
        ) : null}
        <Wallet />
        {player && me.data?.chips ? <Season streak={me.data.streak ?? 0} chips={me.data.chips} /> : null}
        <Reminders />
        {me.data?.trophies?.length ? <Trophies trophies={me.data.trophies} walletLinked={!!player?.wallet} /> : null}
        <Transfer signedIn={!!player} />
      </View>
    </Screen>
  )
}
