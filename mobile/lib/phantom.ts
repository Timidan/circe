import AsyncStorage from '@react-native-async-storage/async-storage'
import { SignInPayload } from '@solana-mobile/mobile-wallet-adapter-protocol'
import { getBase58Decoder, getBase58Encoder } from '@solana/kit'
import { Linking } from 'react-native'
import nacl from 'tweetnacl'
import { finishSignIn, requestSignIn, signInText, WalletStep } from '@/lib/wallet'

// Sign in with Phantom through Phantom's own links, the way circe's website does on phones (src/lib/phantom.ts there).
// Phantom does not finish a Mobile Wallet Adapter request from this app, so this skips it: two trips to Phantom,
// connect (Phantom says which wallet) and sign (Phantom signs circe's sign-in message), each answered by Phantom
// opening circe://phantom/<step> with its reply encrypted to a key made for this one sign-in (NaCl box).

const PHANTOM = 'https://phantom.com/ul/v1'
const APP = 'https://circe.timidan.xyz'
const KEY = 'phantom-flow'
/** The server's sign-in request lives ten minutes; so does this. */
const FLOW_MS = 10 * 60_000

type Flow = {
  at: number
  /** This sign-in's own encryption key, base58. */
  secret: string
  input: SignInPayload
  server: boolean
  /** Set once Phantom has connected: the shared key (base58), the wallet, and the exact text it is asked to sign. */
  shared?: string
  address?: string
  message?: string
}

const b58 = getBase58Encoder() // text to bytes
const s58 = getBase58Decoder() // bytes to text
const bytes = (s: string) => new Uint8Array(b58.encode(s))

/** What a stopped sign-in says, by Phantom's error code. 4001 is a request the person turned down. */
const stopped = (code: string) =>
  new Error(
    code === '4001'
      ? 'You closed the request in Phantom. Nothing was signed.'
      : 'Phantom stopped before signing. Try again.',
  )

function decrypt(data: string | undefined, nonce: string | undefined, shared: Uint8Array): Record<string, string> {
  const plain = data && nonce ? nacl.box.open.after(bytes(data), bytes(nonce), shared) : null
  if (!plain) throw new Error("Phantom's reply could not be read. Try again.")
  return JSON.parse(new TextDecoder().decode(plain))
}

async function load(): Promise<Flow> {
  const raw = await AsyncStorage.getItem(KEY)
  const flow = raw ? (JSON.parse(raw) as Flow) : null
  if (!flow || Date.now() - flow.at > FLOW_MS) throw new Error('That sign-in has expired. Tap Phantom again.')
  return flow
}

/** Step one: ask the server for a sign-in request, then open Phantom to connect. */
export async function startPhantom(): Promise<void> {
  const { input, server } = await requestSignIn()
  const keys = nacl.box.keyPair()
  const flow: Flow = { at: Date.now(), input, secret: s58.decode(keys.secretKey), server }
  await AsyncStorage.setItem(KEY, JSON.stringify(flow))
  const q = new URLSearchParams({
    app_url: APP,
    cluster: 'mainnet-beta',
    dapp_encryption_public_key: s58.decode(keys.publicKey),
    redirect_link: 'circe://phantom/connected',
  })
  await Linking.openURL(`${PHANTOM}/connect?${q}`)
}

/**
 * Phantom's reply to connect: read which wallet it is, then ask Phantom to sign circe's sign-in message for it.
 * Returns the wallet's address.
 */
export async function phantomConnected(reply: Record<string, string | undefined>): Promise<string> {
  if (reply.errorCode) throw stopped(reply.errorCode)
  const flow = await load()
  const theirs = reply.phantom_encryption_public_key ? bytes(reply.phantom_encryption_public_key) : null
  if (theirs?.length !== nacl.box.publicKeyLength) throw new Error("Phantom's reply could not be read. Try again.")
  const shared = nacl.box.before(theirs, bytes(flow.secret))
  const { public_key: address, session } = decrypt(reply.data, reply.nonce, shared)
  const message = signInText(flow.input, address)
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...flow, address, message, shared: s58.decode(shared) }))
  const nonce = nacl.randomBytes(nacl.box.nonceLength)
  const payload = JSON.stringify({ display: 'utf8', message: s58.decode(new TextEncoder().encode(message)), session })
  const q = new URLSearchParams({
    dapp_encryption_public_key: s58.decode(nacl.box.keyPair.fromSecretKey(bytes(flow.secret)).publicKey),
    nonce: s58.decode(nonce),
    payload: s58.decode(nacl.box.after(new TextEncoder().encode(payload), nonce, shared)),
    redirect_link: 'circe://phantom/signed',
  })
  await Linking.openURL(`${PHANTOM}/signMessage?${q}`)
  return address
}

/** Phantom's reply to signMessage: check the signature here and on the server, which links or signs in the wallet. */
export async function phantomSigned(reply: Record<string, string | undefined>): Promise<WalletStep> {
  if (reply.errorCode) throw stopped(reply.errorCode)
  const flow = await load()
  if (!flow.shared || !flow.address || !flow.message) throw new Error('That sign-in has expired. Tap Phantom again.')
  const { signature } = decrypt(reply.data, reply.nonce, bytes(flow.shared))
  const step = await finishSignIn(flow.input, flow.server, {
    address: flow.address,
    signature: bytes(signature ?? ''),
    signedMessage: new TextEncoder().encode(flow.message),
  })
  await AsyncStorage.removeItem(KEY)
  return step
}
