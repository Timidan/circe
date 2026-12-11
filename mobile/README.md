# circe for Android

The native Android app for [circe](https://circe.timidan.xyz), a free weekly pick-five market game: pick one asset from each of five lists, name a captain, and score by where each pick finishes in its list over seven days. Built for the Seeker Mobile Apps track of Long Tail (Coingecko API x Superteam). Version 0.1.2 is live on the Solana dApp Store. Version 0.1.3 fixes wallet sign-in on Android 15 and later, where 0.1.2 ended with "No connection" after the wallet approved: Android cuts a background app off the network, and the app now waits until it is back in front before it sends the signature to the server.

It started from Solana Mobile's official `expo-kit-minimal` template (`npx solana-mobile@latest create`, commit `cf38abc` is the untouched scaffold): Expo SDK 58, React Native 0.88. The template's wallet layer (Seeker Connect) was replaced on 8 Dec by the plain Mobile Wallet Adapter library that circe's website already uses on Android: Seeker Connect left Phantom stuck on a real phone (see below).

## What is in it

| Screen    | What it does                                                                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| This week | The week in play (your place and points, your five as cards, the race, the two Solana seals as a timeline), the week taking picks, and its five lists with live prices |
| Pick      | One list at a time, the five in a dock, captain and backup, boost, then "Join week N", which puts the five on the public table                                         |
| Leagues   | The public table, your leagues, start one (classic, head to head, survivor, optionally Seeker owners only), join by code, a league's table and matches                 |
| You       | Wallet sign-in (Connect wallet or Use Phantom), weeks in a row, boosts, trophies and Mint to wallet, reminders, move to another phone                                  |
| Asset     | Any asset's price, last 7 days, its week in its list, and its Coingecko page                                                                                           |

Phone-only: local reminders, made on the phone with no push service (a day and two hours before picks close while your five are not in, and live-week check-ins halfway through and six hours before final prices), the share sheet for a week and for a league invite, a short haptic tick on a pick.

## How Coingecko API is used

Every price, list, chart and market fact in the app is Coingecko's. The five lists are built by fixed rules from Coingecko's market data and, for the two Solana lists, its onchain pool and token data; scores come from each asset's Coingecko price at the deadline and through the week. The app holds no API key: it reads circe's own server, which is the only thing that talks to Coingecko. "Powered by Coingecko API" is shown, linked, under every screen that shows this data and in each asset's panel.

## How Solana Mobile is used

- **Mobile Wallet Adapter.** "Connect wallet" connects and signs in with one approval in the wallet app (Sign In With Solana), using `@solana-mobile/mobile-wallet-adapter-protocol`, Solana Mobile's own library, with the same settings as circe's website on Android. The app checks the answer itself (the message names circe, the address and the request's nonce, and the ed25519 signature is the address's own) before sending it to the server, which links the wallet to the player. A wallet without one-step sign-in is asked to sign the same message in the same visit. No transaction is sent and nothing is paid, so the wallet is asked for mainnet, which every wallet supports.
- **Use Phantom.** A second button signs in through Phantom's own deeplinks (`phantom.com/ul/v1`: connect, then sign message), the way circe's website signs in with Phantom on phones. Phantom's replies come back on `circe://phantom/…`, encrypted with NaCl box (`lib/phantom.ts`); the phone and then the server check the signature. Checked on the emulator against a script that plays Phantom's side of the protocol. **Not yet tried with the real Phantom app on a phone.**
- **Why not Seeker Connect.** The template's Seeker Connect drops the one-step sign-in for wallets on the older protocol, which Phantom uses, and asks for a second request instead. On a real phone Phantom opened and never came back. circe's website had met the same thing and fixed it with the one-step sign-in this app now uses.
- **Seeker Genesis Token and `.skr` names.** With a wallet connected, the You screen says whether it holds a Seeker Genesis Token and shows its primary `.skr` name in place of the address, read from mainnet with Solana Mobile's own packages. Nothing is signed for either.
- **Seeker-only leagues.** A new league can be limited to Seeker owners. The server lets a player start or join one only if their linked wallet holds a Seeker Genesis Token, read from mainnet with a port of `@solana-mobile/skr-genesis-token`'s check (`src/lib/seeker.ts`): one phone, one seat.
- **Trophies.** A top score wins a trophy. With a wallet linked, "Mint to wallet" mints it to that wallet as a Metaplex Core asset on devnet. The server's key pays; the player signs nothing.
- **Devnet.** Each week's entries and results are sealed on Solana devnet by the server; the app shows both transactions and opens them in Solana Explorer.

## Build it

Needs JDK 17 and the Android SDK (platform 37, build-tools 37.0.0, NDK 27.1.12297006).

```bash
npm install
```

```bash
npx expo prebuild -p android
```

```bash
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64 -Pexpo.useLegacyPackaging=true
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. The two flags build for phones (arm64-v8a) and x86_64 emulators only, and compress the native libraries, which roughly halves the download.

## Sign a release

Without a key of its own, a release build is signed with Android's shared debug key: fine for testing, refused by the Solana dApp Store. The key never goes in the repo. Make one once, and keep it and its passwords somewhere safe; losing it means no update can ever replace the installed app.

```bash
keytool -genkey -v -keystore ~/circe-release.keystore -alias circe -keyalg RSA -keysize 2048 -validity 10000
```

Then tell Gradle where it is, in `~/.gradle/gradle.properties` on the machine that builds releases (not in this repo):

```
CIRCE_STORE_FILE=/home/you/circe-release.keystore
CIRCE_STORE_PASSWORD=...
CIRCE_KEY_ALIAS=circe
CIRCE_KEY_PASSWORD=...
```

`plugins/with-release-signing.js` writes the signing into the generated Android project, so run `npx expo prebuild -p android` after changing `app.json`. Check which key signed an APK, and read the fingerprint the site's asset-links file needs:

```bash
~/Android/Sdk/build-tools/37.0.0/apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
```

`npx solana-mobile@latest release check .` runs Solana Mobile's own readiness check for the dApp Store.

For development: `./gradlew assembleDebug`, install it, then `npm run dev`. `EXPO_PUBLIC_API_URL=http://localhost:3220` points a development build at a local circe server through `adb reverse tcp:3220 tcp:3220`.

## Checks

```bash
npm test
```

```bash
npm run e2e
```

`npm run e2e` drives the installed app against Solana Mobile's fakewallet: one approval must end in a verified sign-in, and a decline must leave the app disconnected. See `e2e/wallet.sh`.

Where the work stands: `STATUS.md`. What the app still needs from the server: `SERVER-NEEDS.md`.
