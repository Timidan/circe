# circe for Android: status

Last updated 7 Dec 2026, about 20:40 Lagos time.

## In one line

An installable release APK exists, opens on circe's live week from production, and connects and signs in through Mobile Wallet Adapter against Solana Mobile's fake wallet. It has not yet run on a real phone or against a real wallet.

## The APK

| File | For | Size |
|---|---|---|
| `mobile/builds/circe-0.1.0-phone-arm64.apk` | Your phone (and a Seeker) | 24 MB |
| `mobile/builds/circe-0.1.0-emulator-and-phone.apk` | Emulators and phones | 36 MB |

Both are release builds (no Metro needed), with their native libraries compressed to halve the download, signed with Android's shared **debug key**. That installs anywhere but is not acceptable for the dApp Store, and when a real release key replaces it you must uninstall this build first. `builds/` is not in git.

**To put it on your phone:** copy `circe-0.1.0-phone-arm64.apk` to the phone and open it (allow "install unknown apps" for the file manager when Android asks). Or, with USB debugging on and the phone plugged in:

```bash
~/Android/Sdk/platform-tools/adb install -r ~/Desktop/longball-seeker/mobile/builds/circe-0.1.0-phone-arm64.apk
```

It talks to `https://circe.timidan.xyz`. A squad you save in it is a real squad on production.

## Verified, and how

All on an Android 16 virtual device, release APK, fresh install, production server unless said.

| What | Evidence |
|---|---|
| Gradle builds the APK locally, no Expo account, no EAS | `BUILD SUCCESSFUL`, `~/Android/dl/gradle-release-packed.log` |
| Template's own wallet test on the untouched demo: connect, sign message, sign in, four wallet failures | 11 of 11, `evidence/fakewallet-e2e-template-demo.log` |
| circe's own flow: Connect wallet, one approval in the fake wallet, signature verified; a decline leaves it disconnected | 2 of 2, `evidence/wallet-e2e-circe.log`, `release-3-…`, `release-4-…png` |
| A wallet without one-step sign-in falls back to connect and sign message and still verifies | By hand, fake wallet's "simulate sign in not supported" |
| First screen is the live week from production with its real devnet seal transaction | `evidence/release-1-home-live-week.png` |
| The five lists with live production prices, Coingecko credited and linked | `evidence/release-2-lists-live.png` |
| Asset panel from a live card where production has no asset route | By hand: falls back to the week's own figures |
| No Coingecko key or server secret in the APK | Searched the code bundle: none |
| Pick, save, the entered five, Your week, standings, leagues, league table and matches, profile, move to another phone | Development build against a **local** server with seeded weeks (`evidence/your-week.png`) |
| A new player is still signed in after the app is killed 1.5 s after saving | Development build, local server |
| Reminders are scheduled a day and two hours before the next deadline | Android's alarm list on the virtual device |

## Not verified

- **A real phone and a real wallet.** Nothing has run on hardware, on a Seeker, or against Phantom, Solflare or the Seed Vault wallet. The native "Sign in with Seeker" button (shown only when Seeker's own wallet is present) has never been drawn.
- **The race chart has never been drawn.** The server has no route for it yet, so the code is written to the shape in `SERVER-NEEDS.md` and is unseen.
- **Linking a wallet to a player.** The server has no sign-in route yet, so the app checks the signature on the phone and says "Signature checked on this phone". It links nothing until the lead adds the routes; then the fallback in `lib/wallet.ts` goes.
- **Saving a squad from the app on production.** Only done against the local server, to keep test players out of production.
- **A reminder actually ringing.** Only its scheduling was checked. Android may deliver it up to an hour late (no exact-alarm permission).
- **The wallet reports circe as unverified.** The fake wallet shows "Status: Verification failed" because the site has no `/.well-known/assetlinks.json` naming the app (`SERVER-NEEDS.md`, 5). A real wallet may warn in the same place.

## Not started

- Home-screen widget with the week's points.
- Seeker extras that earn bonus points: Seeker Genesis Token check, `.skr` name, SKR.
- A release signing key, the GitHub release, the demo video, screenshots in the root README.

## Decisions for the owner

1. **Release key.** Who makes and holds the keystore? It must exist before the first GitHub release: the asset-links fingerprint and the dApp Store both depend on it, and changing it later forces every tester to reinstall. It stays out of git.
2. **Track.** Seeker or Consumer is decided at submission. As of now the APK is a real native app with the wallet flow working on an emulator; the open risk is real hardware.
3. **Try it on your phone with Phantom.** That is the single most useful check left, and only you can do it.

## Where things are

- **Code:** `/home/timidan/Desktop/longball-seeker`, branch `seeker-app`, a git worktree of circe cut from `redesign`. Only `mobile/` is touched. (The worktree the app first gave the session belongs to the `~/.config` dotfiles repo; nothing was committed there.)
- **Toolchain, user level, no sudo:** JDK 17 at `~/.jdks/temurin-17`; Android SDK at `~/Android/Sdk` (platform 37.0, build-tools 37.0.0, NDK 27.1.12297006, CMake, emulator, Android 36 image). Installing it accepted Google's Android SDK licence.
- **Virtual device:** `circe` (Pixel 7, Android 16), with the fake wallet installed.
- **Template:** `expo-kit-minimal` from `npx solana-mobile@latest create`; commit `cf38abc` is the untouched scaffold.
- **Left running by the session:** the virtual device, Metro on port 8081, and a circe dev server on port 3220 from this worktree with its own database (`data/dev.db`, seeded). Stop them with `adb emu kill` and by ending the two `node` processes; nothing depends on them.

## Rebuild

```bash
export JAVA_HOME=~/.jdks/temurin-17 ANDROID_HOME=~/Android/Sdk PATH=~/.jdks/temurin-17/bin:~/Android/Sdk/platform-tools:$PATH
```

```bash
cd ~/Desktop/longball-seeker/mobile/android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a -Pexpo.useLegacyPackaging=true
```

`-Pexpo.useLegacyPackaging=true` compresses the native libraries (48 MB down to 24 MB for the phone build); the two-chip build that passed the wallet test on the virtual device was packed the same way. `android/` is generated by `npx expo prebuild -p android` and is not in git, so signing must be set from a Gradle property or a config plugin, not edited by hand.

## Next

1. Owner installs the phone APK and tries Connect wallet with Phantom on devnet.
2. Lead adds the routes in `SERVER-NEEDS.md` (1 and 2 first); then remove the phone-only fallback, draw the race, and re-run `npm run e2e`.
3. Trim Android permissions the app does not use (storage, cloud messaging) through `blockedPermissions`.
4. Seeker extras, then the widget if time allows.
5. Release key, GitHub release, video, README screenshots.
