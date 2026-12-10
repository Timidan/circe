# Solana dApp Store listing

Everything the Publisher Portal (publish.solanamobile.com) asks for, ready to paste. The portal steps that need the owner (account, KYC, publisher wallet, signing) are at the end.

## Files

| Field                              | File                                                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| APK                                | `mobile/builds/circe-0.1.0-dapp-store.apk` (not in git; signed with the release key, versionCode 1, arm64-v8a) |
| App icon, 512×512, no transparency | `icon-512.png`                                                                                                 |
| Banner, 1200×600                   | `banner-1200x600.png`                                                                                          |
| Screenshots, 9:16, 1080×1920       | `1-home.png`, `2-pick.png`, `3-week.png`, `4-asset.png`, `5-you.png` (in this order)                           |

## Text

- **Package name:** `xyz.timidan.circe` (fixed for good once the listing is created)
- **App name** (25 max): `circe`
- **Short description** (50 max): `Pick five each week. Beat your friends.`
- **Long description:**

  > circe is a free weekly market game. Each week you pick one asset from each of five lists: a blue-chip coin, a Solana token, a new Solana token, a tokenized stock, and gold or a fund. Over the next seven days, the pick that rises most in its list scores most, and your captain counts double.
  >
  > Play the public table or start a league with friends: classic, head to head or survivor. Check in any day to see what moved today, which of this week's coins are trending on Coingecko, and where your five stand in their lists.
  >
  > Every squad is sealed on Solana devnet at the deadline, and the results at the end of the week, so anyone can check the table.
  >
  > Sign in with your Solana wallet over Mobile Wallet Adapter. Signing is free and sends no transaction.
  >
  > Prices, lists and market data: Powered by Coingecko API. A game, not advice: there is no entry fee and nothing of cash value to win.

- **What's new:** `First release.`
- **Website:** https://circe.timidan.xyz
- **Terms of use:** https://circe.timidan.xyz/terms (live after the next deploy)
- **Privacy policy:** https://circe.timidan.xyz/privacy (live after the next deploy)
- **Support and contact email:** chosen by the owner; set the same address as `CIRCE_CONTACT_EMAIL` on the server so the terms and privacy pages show it.

## Owner-only steps

1. Sign up at publish.solanamobile.com, create the publisher profile, and complete KYC. No app can be added until KYC is approved.
2. Connect a dedicated publisher wallet with a little mainnet SOL. It can never be changed for this app.
3. Add the dApp with the fields above; approve the transaction that mints the App NFT.
4. Releases > New Version: upload the APK, paste What's new, Submit, and approve every signing request.

Review typically takes 3 to 4 business days for a new app.

## Release key

`~/.config/circe/circe-release.jks` (alias `circe`), password in `~/.gradle/gradle.properties` as `CIRCE_STORE_PASSWORD`. Every update must be signed with this key: back up both somewhere safe. Certificate SHA-256: `48:94:95:CF:42:DE:9B:76:B1:AF:62:2F:75:92:30:1F:3D:83:5F:13:D3:AF:40:8E:17:65:11:2E:13:D4:DD:15` (also in `public/.well-known/assetlinks.json`).
