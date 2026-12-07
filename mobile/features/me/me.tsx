import { SeekerConnect, SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { Icon } from '@/components/icons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Screen, WalletAvatar } from '@/components/shell'
import { Button } from '@/components/ui'
import { api, Chip, Trophy } from '@/lib/api'
import { short } from '@/lib/format'
import { useMe } from '@/lib/queries'
import { color, type } from '@/lib/theme'
import { walletSignIn, WalletStep } from '@/lib/wallet'

/** What a finished sign-in did, in the player's words. */
const DONE: Record<WalletStep['done'], (nickname: string) => string> = {
  checked: () => 'Signature checked on this phone',
  linked: (n) => `Linked to ${n}`,
  ready: () => 'Connected. It becomes your wallet when you save your first five',
  'signed-in': (n) => `Signed in as ${n}`,
}

/** The wallet: connect and sign in with one approval in the wallet app, or see which wallet this phone holds. */
function Wallet() {
  const { account, disconnect, signIn } = useSeekerWallet()
  const queryClient = useQueryClient()
  // Which wallet a connection would reach on this phone: Seeker's own, another wallet app, or none.
  const reach = useQuery({ queryFn: () => SeekerConnect.walletAvailability(), queryKey: ['wallet-reach'] }).data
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
      setError(e instanceof Error ? e.message : 'The wallet did not answer. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 16, padding: 20 }}>
      <Text style={type.sans(18, '500')}>Wallet</Text>
      {account ? (
        <>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <WalletAvatar address={account.address} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={type.mono(16, '500')}>{short(account.address, 6, 6)}</Text>
              <Text style={[type.small, step ? { color: color.up } : null]}>
                {step ? DONE[step.done](step.nickname) : 'Connected'}
              </Text>
            </View>
          </View>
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
            {reach === 'none'
              ? 'No Solana wallet app on this phone. Install one, then come back here.'
              : 'Sign in with your Solana wallet. Signing is free and sends no transaction.'}
          </Text>
          {reach === 'certified' ? (
            <SeekerConnectButton
              enabled={!busy}
              onPress={() => void connect()}
              style={{ height: 56 }}
              testID="sign-in-with-seeker"
              theme="dark"
              variant="sign-in"
            />
          ) : (
            <Button disabled={busy || reach === 'none'} title={busy ? 'Waiting for the wallet' : 'Connect wallet'} onPress={() => void connect()} />
          )}
        </>
      )}
      {error ? <Text style={type.sans(15, '400', color.down)}>{error}</Text> : null}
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
          style={{ alignItems: 'center', borderTopColor: color.line, borderTopWidth: i ? 1 : 0, flexDirection: 'row', justifyContent: 'space-between', minHeight: 52 }}
        >
          <Text style={type.sans(16, '400')}>{name}</Text>
          <Text style={[type.sans(16, '500'), { fontVariant: ['tabular-nums'] }]}>{value}</Text>
        </View>
      ))}
    </View>
  )
}

/** What a player has won: a week's or a season's top score, across circe or in one league. No money, no prize. */
function Trophies({ trophies }: { trophies: Trophy[] }) {
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, paddingHorizontal: 20, paddingVertical: 16 }}>
      <Text style={type.sans(18, '500')}>Trophies</Text>
      {trophies.map((t, i) => (
        <View key={i} style={{ alignItems: 'center', borderTopColor: color.line, borderTopWidth: i ? 1 : 0, flexDirection: 'row', gap: 12, minHeight: 56 }}>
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
  const make = useMutation({ mutationFn: () => api<{ code: string; expires_at: number }>('/api/me/transfer', {}) })
  const claim = useMutation({
    mutationFn: () => api('/api/me/claim', { code: typed.trim() }),
    onSuccess: () => {
      setTyped('')
      return queryClient.invalidateQueries()
    },
  })
  return (
    <View style={{ backgroundColor: color.pitch, borderRadius: 18, gap: 12, padding: 20 }}>
      <Text style={type.sans(18, '500')}>Move to another phone</Text>
      {signedIn ? (
        make.data ? (
          <>
            <Text selectable style={[type.mono(28, '500'), { letterSpacing: 2 }]}>
              {make.data.code}
            </Text>
            <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22 }]}>
              Type this code on the other phone within 15 minutes. It works once, and signs this phone out when it is used.
            </Text>
          </>
        ) : (
          <>
            <Text style={[type.sans(15, '400', color.soft), { lineHeight: 22 }]}>
              Get a one-use code here, then type it in circe on the other phone.
            </Text>
            <Button kind="secondary" disabled={make.isPending} title={make.isPending ? 'Making a code' : 'Get a code'} onPress={() => make.mutate()} />
          </>
        )
      ) : null}
      {make.isError ? <Text style={type.sans(15, '500', color.down)}>{make.error.message}</Text> : null}
      <Text style={[type.sans(15, '400', color.soft), { marginTop: signedIn ? 8 : 0 }]}>
        {signedIn ? 'Or bring a player here with a code from another phone.' : 'Already play on another phone? Type its code here.'}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TextInput
          accessibilityLabel="Code from another phone"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={16}
          onChangeText={setTyped}
          style={[type.mono(16), { borderColor: color.edge, borderRadius: 12, borderWidth: 1, flex: 1, height: 48, paddingHorizontal: 12 }]}
          value={typed}
        />
        <Button kind="secondary" disabled={claim.isPending || typed.trim().length < 4} title={claim.isPending ? 'Checking' : 'Use code'} onPress={() => claim.mutate()} />
      </View>
      {claim.isError ? <Text style={type.sans(15, '500', color.down)}>{claim.error.message}</Text> : null}
    </View>
  )
}

export function MeScreen() {
  const me = useMe()
  const player = me.data?.player
  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <Text style={[type.display(40), { marginBottom: 20, marginTop: 12 }]}>{player ? player.nickname : 'You'}</Text>
      <View style={{ gap: 16 }}>
        {player && me.data?.chips ? <Season streak={me.data.streak ?? 0} chips={me.data.chips} /> : null}
        <Wallet />
        {me.data?.trophies?.length ? <Trophies trophies={me.data.trophies} /> : null}
        <Transfer signedIn={!!player} />
      </View>
    </Screen>
  )
}
