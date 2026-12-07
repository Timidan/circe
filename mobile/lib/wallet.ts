import { SeekerSignInPayload, SeekerSignInResult } from '@solana-mobile/seeker-connect-react-native'
import { Address, getPublicKeyFromAddress, SignatureBytes, verifySignature } from '@solana/kit'
import { fromByteArray } from 'react-native-quick-base64'
import { API, api, ApiError } from '@/lib/api'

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

type SignIn = (payload: SeekerSignInPayload) => Promise<SeekerSignInResult>

export async function walletSignIn(signIn: SignIn): Promise<WalletStep> {
  let input: SeekerSignInPayload
  let server = true
  try {
    input = await api<SeekerSignInPayload>('/api/wallet/sign-in', {})
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e
    // ponytail: until the server has the routes in SERVER-NEEDS.md (1), the phone writes the request itself and
    // checks the answer itself. That proves the wallet flow; it links nothing. Delete this branch once they exist.
    server = false
    input = localInput()
  }
  const signed = await signIn(input)
  await check(input, signed)
  if (!server) return { address: signed.address, done: 'checked', nickname: '' }
  const step = await api<Pick<WalletStep, 'done' | 'nickname'>>('/api/wallet/signed-in', {
    address: signed.address,
    signature: fromByteArray(signed.signature),
    signedMessage: fromByteArray(signed.signedMessage),
  })
  return { ...step, address: signed.address }
}

function localInput(): SeekerSignInPayload {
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
export async function check(input: SeekerSignInPayload, signed: SeekerSignInResult) {
  const text = new TextDecoder().decode(signed.signedMessage)
  const [first, second] = text.split('\n')
  const named = first === `${input.domain} wants you to sign in with your Solana account:` && second === signed.address
  if (!named || !text.includes(`Nonce: ${input.nonce}`)) throw new Error('The wallet signed a different message.')
  const key = await getPublicKeyFromAddress(signed.address as Address)
  const good = await verifySignature(key, signed.signature as SignatureBytes, signed.signedMessage)
  if (!good) throw new Error('The signature does not match this wallet.')
}
