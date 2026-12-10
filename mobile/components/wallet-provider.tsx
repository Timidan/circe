import AsyncStorage from '@react-native-async-storage/async-storage'
import { SignInPayload, transact } from '@solana-mobile/mobile-wallet-adapter-protocol'
import { getAddressDecoder } from '@solana/kit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'
import { toByteArray } from 'react-native-quick-base64'
import { AppConfig } from '@/constants/app-config'

// The wallet, through Solana's Mobile Wallet Adapter: the same protocol, library and settings as circe's website on
// Android, which signs in with Phantom on a real phone. One trip to the wallet app connects and signs in with one
// approval. Nothing the wallet issues is kept between trips: a kept authorization comes back unsigned, and asking an
// older wallet for a second request in the same visit is what left Phantom stuck. Only the proven address is kept.

/** The wallet's answer to a sign-in: the address, the message it wrote and signed, and the signature. */
export type SignedIn = { address: string; signedMessage: Uint8Array; signature: Uint8Array }

type WalletContext = {
  /** The address proven by the last sign-in on this phone, until disconnected. */
  address?: string
  signIn: (payload: SignInPayload) => Promise<SignedIn>
  /** Keep an address proven some other way (Phantom's own links). */
  remember: (address: string) => Promise<void>
  disconnect: () => Promise<void>
}

const Context = createContext<WalletContext>({} as WalletContext)
const KEY = 'wallet-address'
// Sign-in only, so no network is touched: mainnet is what every wallet supports, Phantom included. The weeks are
// sealed on devnet by the server; that is unrelated to the wallet.
const CHAIN = 'solana:mainnet'

export const useWallet = () => useContext(Context)

export function WalletProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const address = useQuery({ queryFn: () => AsyncStorage.getItem(KEY), queryKey: [KEY] }).data ?? undefined

  const value = useMemo<WalletContext>(
    () => ({
      address,
      async remember(proven) {
        await AsyncStorage.setItem(KEY, proven)
        queryClient.setQueryData([KEY], proven)
      },
      async disconnect() {
        await AsyncStorage.removeItem(KEY)
        queryClient.setQueryData([KEY], null)
      },
      async signIn(payload) {
        const result = await transact((wallet) =>
          wallet.authorize({ chain: CHAIN, identity: AppConfig.identity, sign_in_payload: payload }),
        )
        // The library signs the message itself, in the same visit, for a wallet that returns no sign-in result.
        const out = result.sign_in_result
        if (!out) throw new Error('The wallet did not sign in. Try again.')
        const signedIn = {
          address: getAddressDecoder().decode(toByteArray(out.address)),
          signature: toByteArray(out.signature),
          signedMessage: toByteArray(out.signed_message),
        }
        await AsyncStorage.setItem(KEY, signedIn.address)
        queryClient.setQueryData([KEY], signedIn.address)
        return signedIn
      },
    }),
    [address, queryClient],
  )

  return <Context.Provider value={value}>{children}</Context.Provider>
}
