import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { Screen } from '@/components/shell'
import { Button } from '@/components/ui'
import { useWallet } from '@/components/wallet-provider'
import { phantomConnected, phantomSigned } from '@/lib/phantom'
import { short } from '@/lib/format'
import { color, type } from '@/lib/theme'

// Where Phantom sends its replies: circe://phantom/connected, then circe://phantom/signed. Each reply is handled once.

export function PhantomScreen() {
  const { step, ...reply } = useLocalSearchParams<Record<string, string>>()
  const { remember } = useWallet()
  const queryClient = useQueryClient()
  const [state, setState] = useState<{ text: string; error?: boolean; done?: boolean }>({
    text: 'Reading Phantom’s reply',
  })
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    void (async () => {
      try {
        if (step === 'connected') {
          const address = await phantomConnected(reply)
          setState({ text: `Connected ${short(address, 4, 4)}. Sign in Phantom to finish.` })
          // Phantom answers the sign request on a screen of its own; this one should not wait under it.
          if (router.canGoBack()) router.back()
        } else if (step === 'signed') {
          const done = await phantomSigned(reply)
          await remember(done.address)
          await queryClient.invalidateQueries()
          setState({
            done: true,
            text:
              done.done === 'linked'
                ? `Linked to ${done.nickname}.`
                : done.done === 'signed-in'
                  ? `Signed in as ${done.nickname}.`
                  : done.done === 'ready'
                    ? 'Wallet ready. Pick your five to make it yours.'
                    : 'Signed in with Phantom.',
          })
        } else {
          setState({ error: true, text: 'Phantom sent an answer circe does not know.' })
        }
      } catch (e) {
        setState({ error: true, text: e instanceof Error ? e.message : 'Phantom stopped before signing. Try again.' })
      }
    })()
  }, [queryClient, remember, reply, step])

  return (
    <Screen stack onBack={() => router.navigate('/me')}>
      <Text style={[type.display(36), { marginTop: 8 }]}>Phantom</Text>
      <Text
        accessibilityRole={state.error ? 'alert' : undefined}
        style={[type.sans(16, '400', state.error ? color.down : color.soft), { lineHeight: 23, marginTop: 12 }]}
      >
        {state.text}
      </Text>
      {state.done || state.error ? (
        <View style={{ marginTop: 20 }}>
          <Button title={state.done ? 'Done' : 'Back to You'} onPress={() => router.navigate('/me')} />
        </View>
      ) : null}
    </Screen>
  )
}
