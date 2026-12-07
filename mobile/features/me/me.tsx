import { SeekerConnect, SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Screen, WalletAvatar } from '@/components/shell'
import { Button } from '@/components/ui'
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

export function MeScreen() {
  const me = useMe()
  const player = me.data?.player
  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <Text style={[type.display(40), { marginBottom: 20, marginTop: 12 }]}>{player ? player.nickname : 'You'}</Text>
      <Wallet />
    </Screen>
  )
}
