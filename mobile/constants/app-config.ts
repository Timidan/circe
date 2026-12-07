import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaDevnet, SolanaCluster } from '@wallet-ui/react-native-kit'

export class AppConfig {
  // circe seals each week on devnet, so the wallet is asked for devnet too. Signing in sends no transaction.
  static cluster: SolanaCluster = createSolanaDevnet({ url: 'https://api.devnet.solana.com' })
  // What a wallet shows on its approval sheet. The icon is read from the site: circe.timidan.xyz/icon-192.png.
  static identity: DappIdentity = { icon: 'icon-192.png', name: 'circe', uri: 'https://circe.timidan.xyz' }
}
