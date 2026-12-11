# Solana dApp Store listing

Everything the Publisher Portal (publish.solanamobile.com) asks for, ready to paste. The portal steps that need the owner (account, KYC, publisher wallet, signing) are at the end.

## Files

| Field                              | File                                                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| APK                                | `mobile/builds/circe-0.1.2-dapp-store.apk` (not in git; signed with the release key, versionCode 3, arm64-v8a) |
| App icon, 512×512, no transparency | `icon-512.png`                                                                                                 |
| Banner, 1200×600                   | `banner-1200x600.png`                                                                                          |
| Screenshots, 9:16, 1080×1920       | `1-home.png`, `2-pick.png`, `3-week.png`, `4-asset.png`, `5-you.png` (in this order)                           |

## Text

- **Package name:** `xyz.timidan.circe` (fixed for good once the listing is created)
- **App name** (25 max): `circe`
- **Short description** (50 max): `Free weekly fantasy leagues for crypto` (consumer copy written with Neon, 10 Dec)
- **Description:**

  > circe is your fantasy league for crypto. Every week, build a free lineup from five Coingecko lists: a blue-chip coin, a Solana token, a new Solana token, a tokenized stock, and gold or a fund. Name a captain for double points and score as your picks lead their lists over seven days. Play the public table, Seeker-only leagues, or private classic, head to head, and survivor leagues with friends. Check daily movers, live standings, and the race chart. Wallet sign-in is free with no transaction. Every call is sealed on Solana as your public record. Just a game, not financial advice.

- **Editor's Choice headline:** `Turn your market calls into a weekly league`
- **Editor's Choice tag:** `Fantasy game`
- **Editor's Choice graphic, 1200×1200:** `editors-choice-1200x1200.png`
- **What's new:** `First release.`
- **Website:** https://circe.timidan.xyz
- **Terms of use:** https://circe.timidan.xyz/terms (live after the next deploy)
- **Privacy policy:** https://circe.timidan.xyz/privacy (live after the next deploy)
- **Support and contact email:** the owner's own address (entered in the portal, kept off the website).

## Resubmission after the 10 Dec rejection

Approved: 0.1.2 is live in the store since 11 Dec. The description line below goes out as a separate listing update.

The reviewer stopped after picking five: the captain step had no button until a coin was tapped, and the app never used the listing's words "public table". Version 0.1.2 (versionCode 3) fixes both. Create a new submission with:

- **APK:** `mobile/builds/circe-0.1.2-dapp-store.apk`
- **What's new:** `Clearer first week: the captain step always shows its next step, and saving your five now says you've joined the week's public table.`
- **Description:** the one above, with this added after "...survivor leagues with friends.":

  > To play: tap Pick your five to join, pick one from each list, tap one of your five to make it captain, then tap Join week. You're on the public table, and scoring starts when picks close.

- **Notes for the reviewer** (in the submission's notes field, if it has one, or in a reply to the rejection email):

  > Thank you for the review. The steps to join the public table are now shown in the app:
  >
  > 1. On Home, tap "Pick your five to join".
  > 2. Pick one asset from each of the five lists. Each tap moves to the next list.
  > 3. On the Captain step, tap one of your five. The button reads "Tap a coin to choose your captain" until you do. Then tap "Next: review".
  > 4. Type a nickname (no account or wallet needed) and tap "Join week N".
  > 5. Home now says "You're in, on the public table". The Leagues tab also has a Public table row.
  >    Scoring for a week starts when its picks close, so a new entry has no points yet. The week being played is shown under "Week N Live" on Home, with its full table one tap away. Wallet sign-in is optional and sends no transaction.

## Update 0.1.3 (versionCode 4)

0.1.2 cannot finish a wallet sign-in on Android 15 and later: the wallet approves, then circe shows "No connection. Check the network and try again." Android cuts a background app off the network, and circe sent the signature to its server while the wallet was still on screen. 0.1.3 waits until circe is back in front. Releases > New Version:

- **APK:** `mobile/builds/circe-0.1.3-release.apk` (arm64-v8a and x86_64, release key)
- **What's new:** `Fixes wallet sign-in on newer Android phones, where approving in the wallet ended with "No connection".`

## Owner-only steps

1. Sign up at publish.solanamobile.com, create the publisher profile, and complete KYC. No app can be added until KYC is approved.
2. Connect a dedicated publisher wallet with a little mainnet SOL. It can never be changed for this app.
3. Add the dApp with the fields above; approve the transaction that mints the App NFT.
4. Releases > New Version: upload the APK, paste What's new, Submit, and approve every signing request.

Review typically takes 3 to 4 business days for a new app.

## Release key

`~/.config/circe/circe-release.jks` (alias `circe`), password in `~/.gradle/gradle.properties` as `CIRCE_STORE_PASSWORD`. Every update must be signed with this key: back up both somewhere safe. Certificate SHA-256: `48:94:95:CF:42:DE:9B:76:B1:AF:62:2F:75:92:30:1F:3D:83:5F:13:D3:AF:40:8E:17:65:11:2E:13:D4:DD:15` (also in `public/.well-known/assetlinks.json`).
