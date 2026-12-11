import { SignInPayload } from '@solana-mobile/mobile-wallet-adapter-protocol'
import { Address, getPublicKeyFromAddress, SignatureBytes, verifySignature } from '@solana/kit'
import { AppState } from 'react-native'
import { fromByteArray } from 'react-native-quick-base64'
import { SignedIn } from '@/components/wallet-provider'
import { API, api, ApiError } from '@/lib/api'

/**
 * Resolves once circe is in front again. Android 15 and later cut a background app off the network, and the wallet
 * answers while it is still on screen, so a call to the server made at that moment fails with "No connection".
 */
function untilActive(): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve()
  return new Promise((resolve) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      sub.remove()
      resolve()
    })
  })
}

// Sign in with Solana, in one trip to the wallet: it connects and signs the message in a single approval. No
// transaction is sent and nothing is paid. The server issues the nonce and checks the answer (src/lib/wallet.ts there).

export type WalletStep = {
  /**
   * `linked`: the signed-in player got this wallet. `signed-in`: this phone is now the player who owns it.
   * `ready`: nobody owns it yet; it is held for the player this phone is about to create.
   * `checked`: the signature was checked on this phone only, because the server has no sign-in route yet.
   */
  done: 'linked' | 'signed-in' | 'ready' | 'checked'
  nickname: string
  address: string
}

type SignIn = (payload: SignInPayload) => Promise<SignedIn>

/** The sign-in request: from the server, or written on this phone while the server has no sign-in route. */
export async function requestSignIn(): Promise<{ input: SignInPayload; server: boolean }> {
  try {
    return { input: await api<SignInPayload>('/api/wallet/sign-in', {}), server: true }
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e
    // ponytail: until the server has the routes in SERVER-NEEDS.md (1), the phone writes the request itself and
    // checks the answer itself. That proves the wallet flow; it links nothing. Delete this branch once they exist.
    return { input: localInput(), server: false }
  }
}

/** Check the wallet's answer here, then hand it to the server, which links or signs in the wallet. */
export async function finishSignIn(input: SignInPayload, server: boolean, signed: SignedIn): Promise<WalletStep> {
  await check(input, signed)
  if (!server) return { address: signed.address, done: 'checked', nickname: '' }
  await untilActive()
  const step = await api<Pick<WalletStep, 'done' | 'nickname'>>('/api/wallet/signed-in', {
    address: signed.address,
    signature: fromByteArray(signed.signature),
    signedMessage: fromByteArray(signed.signedMessage),
  })
  return { ...step, address: signed.address }
}

/** Sign in over Mobile Wallet Adapter, in one trip to the wallet. */
export async function walletSignIn(signIn: SignIn): Promise<WalletStep> {
  const { input, server } = await requestSignIn()
  return finishSignIn(input, server, await signIn(input))
}

/** The Sign In With Solana text for this request and address, line for line as the server checks it. */
export const signInText = (p: SignInPayload, address: string) =>
  [
    `${p.domain} wants you to sign in with your Solana account:`,
    address,
    '',
    p.statement ?? '',
    '',
    `URI: ${p.uri}`,
    `Version: ${p.version ?? '1'}`,
    `Nonce: ${p.nonce}`,
    `Issued At: ${p.issuedAt}`,
  ].join('\n')

export function localInput(): SignInPayload {
  const host = new URL(API).host
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
  return {
    domain: host,
    issuedAt: new Date().toISOString(),
    nonce,
    statement: 'Sign in to circe with this wallet. Signing is free and sends no transaction.',
    uri: `https://${host}`,
    version: '1',
  }
}

/**
 * The wallet's answer, checked before it is trusted or sent anywhere: the message names this site, this address and
 * this request's nonce, and the signature over it is the address's own.
 */
export async function check(input: SignInPayload, signed: SignedIn) {
  const text = new TextDecoder().decode(signed.signedMessage)
  const [first, second] = text.split('\n')
  const named = first === `${input.domain} wants you to sign in with your Solana account:` && second === signed.address
  if (!named || !text.includes(`Nonce: ${input.nonce}`)) throw new Error('The wallet signed a different message.')
  const key = await getPublicKeyFromAddress(signed.address as Address)
  const good = await verifySignature(key, signed.signature as SignatureBytes, signed.signedMessage)
  if (!good) throw new Error('The signature does not match this wallet.')
}
