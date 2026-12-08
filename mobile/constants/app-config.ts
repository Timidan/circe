import { AppIdentity } from '@solana-mobile/mobile-wallet-adapter-protocol'

export class AppConfig {
  // What a wallet shows on its approval sheet. The icon is read from the site: circe.timidan.xyz/icon-192.png.
  static identity: AppIdentity = { icon: 'icon-192.png', name: 'circe', uri: 'https://circe.timidan.xyz' }
  /** Where the server seals each week. Shown in the top bar; the wallet itself is never asked to send anything. */
  static sealNetwork = 'Devnet'
}
