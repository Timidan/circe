# circe for Android: status

Last updated 8 Dec 2026, about 01:50 Lagos time.

## In one line

An installable release APK exists, opens on circe's live week from production, and connects and signs in through Mobile Wallet Adapter against Solana Mobile's fake wallet. It has not yet run on a real phone or against a real wallet.

## The APK

| File                                               | For                       | Size  |
| -------------------------------------------------- | ------------------------- | ----- |
| `mobile/builds/circe-0.1.0-phone-arm64.apk`        | Your phone (and a Seeker) | 24 MB |
| `mobile/builds/circe-0.1.0-emulator-and-phone.apk` | Emulators and phones      | 36 MB |

Both are release builds (no Metro needed), with their native libraries compressed to halve the download, signed with Android's shared **debug key**. That installs anywhere but is not acceptable for the dApp Store, and when a real release key replaces it you must uninstall this build first. `builds/` is not in git.

**To put it on your phone:** copy `circe-0.1.0-phone-arm64.apk` to the phone and open it (allow "install unknown apps" for the file manager when Android asks). Or, with USB debugging on and the phone plugged in:

```bash
~/Android/Sdk/platform-tools/adb install -r ~/Desktop/longball-seeker/mobile/builds/circe-0.1.0-phone-arm64.apk
```

It talks to `https://circe.timidan.xyz`. A squad you save in it is a real squad on production.

## Verified, and how

All on an Android 16 virtual device, release APK, fresh install, production server unless said.

| What                                                                                                                    | Evidence                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Gradle builds the APK locally, no Expo account, no EAS                                                                  | `BUILD SUCCESSFUL`, `~/Android/dl/gradle-release-packed.log`                                                                       |
| Template's own wallet test on the untouched demo: connect, sign message, sign in, four wallet failures                  | 11 of 11, `evidence/fakewallet-e2e-template-demo.log`                                                                              |
| circe's own flow: Connect wallet, one approval in the fake wallet, signature verified; a decline leaves it disconnected | 2 of 2, `evidence/wallet-e2e-circe.log`, `release-3-…`, `release-4-…png`                                                           |
| A wallet without one-step sign-in falls back to connect and sign message and still verifies                             | By hand, fake wallet's "simulate sign in not supported"                                                                            |
| First screen is the live week from production with its real devnet seal transaction                                     | `evidence/release-1-home-live-week.png`                                                                                            |
| The five lists with live production prices, Coingecko credited and linked                                               | `evidence/release-2-lists-live.png`                                                                                                |
| Asset panel from a live card where production has no asset route                                                        | By hand: falls back to the week's own figures                                                                                      |
| No Coingecko key or server secret in the APK                                                                            | Searched the code bundle: none                                                                                                     |
| Pick, save, the entered five, Your week, standings, leagues, league table and matches, profile, move to another phone   | Development build against a **local** server with seeded weeks (`evidence/your-week.png`)                                          |
| A new player is still signed in after the app is killed 1.5 s after saving                                              | Development build, local server                                                                                                    |
| Reminders are scheduled a day and two hours before the next deadline                                                    | Android's alarm list on the virtual device                                                                                         |
| The wallet card reads the Seeker Genesis Token and the `.skr` name from mainnet                                         | "Not held" and no name for the fake wallet, on the release build; the same two reads from Node                                     |
| Solana Mobile's own checks                                                                                              | `npx solana-mobile doctor`: ready. `release check`: every item passes except signing, which it cannot read until a real key is set |
| The APK asks only for internet, network state, vibration, notifications, boot (to keep reminders) and wake lock         | `aapt2 dump badging` on the phone APK                                                                                              |

## 8 Dec: Phantom and a leaner home

**Phantom stuck.** The owner tried Connect wallet with Phantom on their phone: Phantom opened and never came back. I had only tested Solana Mobile's test wallet, never Phantom or a Seeker. Seeker Connect, the template's wallet layer, drops the one-step sign-in for wallets on the older adapter protocol, which Phantom uses, and asks for a second request in the same visit; it also asked for devnet and kept the wallet's authorization. circe's website had met a stuck Phantom on the same phone and fixed it with a one-step sign-in on `@solana-mobile/mobile-wallet-adapter-protocol`, mainnet and nothing kept. The app now does exactly that and Seeker Connect is gone. Passes the test wallet, including one that refuses one-step sign-in. **Not yet confirmed with Phantom**: that needs the owner's phone.

**Home.** The owner found it too busy and asked for: what circe is, then the current round, then a peek at the table. A survey of open-source wallet apps' source (Uniswap Wallet, Rainbow, MetaMask Mobile, Backpack; Solana Mobile's own samples) found the same order: status and next action first, a list previewed as 3 to 5 rows with your own rank kept apart, the full list one level down. Home is now one line and one sentence, a round card, and the live week's top three plus your row and a link. The lists moved to Pick, a week's cards, race and seals to its own screen. The You screen opens on the wallet.

## 10 Dec: UI audit and daily reasons to open the app

The owner asked for a UI audit and fixes, and for deeper Coingecko use with a reason to come back every day. A second agent audited every screen and committed the fixes (0197226 to 32cfb7e): reduce-motion respected everywhere, tap targets, error states with retry, 360 px overflow, Pick prices with 7-day sorting and a details button per row, an "All 5 lists" board on a week's screen ranked by this week's Coingecko move with "% picked", tappable rows that open a rival's five and "The favourites", a "since your last visit" line, and opt-in check-in reminders mid-week and 6 hours before scoring ends. Server asks for 24-hour moves, wallet holdings, 30-day charts and Coingecko trending are 6 to 9 in `SERVER-NEEDS.md`; its ranked idea list is in the lead's notes folder, not in the repo.

Then checked on the virtual device and fixed (3b7e318, dafbfb5, 4c15b9f): the "since your last visit" line was overwritten by the 5-minute refetch; moves were filled red and green blocks, now coloured figures; a week's five Solana steps sat above its standings; Home's intro was clipped and its link repeated the heading; the asset price was spaced-out mono; text inputs drew Android's dark bar. The wallet test passes 2 of 2 against the lead's new sign-in routes (`redesign` branch, served locally on a copy of this worktree's database).

Second pass, signed in as a seeded player on the local `redesign` server, then the final release build on production: your pick highlighted on the board, a rival's five opened, the race drawn from the new route, a head-to-head league, the boost and tie-break step, both reminder kinds scheduled in Android's alarm list, a 360 dp screen, and Android's "remove animations" setting (lines and names still drawn). That pass also fixed the race naming the wrong players and the "since your last visit" baseline being lost on a reopen (19f8953). Screenshots are `evidence/10dec-*.png`; the `-local` ones are the local server's seeded players, not production.

**Not checked:** a survivor league screen (the seeded player has none); the "since your last visit" line on screen, which needs a second visit after prices move; a reminder actually firing; Phantom on a real phone.

## 10 Dec, later: four Coingecko routes and main

At the owner's request this session built SERVER-NEEDS 6 to 9 on the server (578cfbc) and showed them in the app (6f3c26f): "In your wallet" and "Trending" on Pick rows, a "Today" sort on Pick and a "This week / Today" switch on a week's board, and on the asset sheet Coingecko's last 30 days, market value and rank, the day's trading, 24-hour and 30-day moves, distance from its high and, for a Solana token, its deepest pool's buys and sells. Checked on the virtual device against a local server running this branch; the 24-hour moves used test prices added to the local database. `seeker-app`, with the lead's `redesign` merged in, is now a local `main` (fast-forward of origin/main, not pushed). The release APKs point at production, where none of the new routes exist until a deploy: there the app hides those parts and signs in with the phone-only check.

## 10 Dec, evening: deployed, in dApp Store review, trophies mintable

- `main` is deployed to circe.timidan.xyz (twice today; the second added trophy minting). Database at version 8. Rollback for the last deploy: `~/longball-prev-20261210-0432`, image `longball-web:predeploy-20261210-0432`, database copy `~/backups/circe-predeploy-20261210-0432` on LuxVPS. `main` is not pushed to GitHub.
- Solana dApp Store: listing published and release v0.1.0 (versionCode 1) In Review since 10 Dec; listing files in `store-listing/`. Release key `~/.config/circe/circe-release.jks`, password in `~/.gradle/gradle.properties`; back both up.
- New since the APK under review (needs an update release with versionCode 2): the Mint button on trophies in You.
- Trophy minting checked with one real devnet mint in a throwaway container (asset `2ZeQAU11…rgsD`, owned by its throwaway winner); no production trophy exists yet, so no real player has minted.

## 10 Dec, night: Phantom, for real this time

The owner's Phantom still hung after the 8 Dec change. Cause, found in the code rather than guessed: circe's website never signs in with Phantom over the Mobile Wallet Adapter on phones; it uses Phantom's own deeplinks (`src/lib/phantom.ts`). The 8 Dec note above wrongly said the app now matched the website. The app now has "Use Phantom": connect and signMessage through `phantom.com/ul/v1`, replies on `circe://phantom/<step>` encrypted with NaCl box (`lib/phantom.ts`), signature checked on the phone and by `/api/wallet/signed-in`. Checked end to end on the virtual device against a local server with a script playing Phantom's side of the protocol (same encryption and replies), and the release build reaches production's sign-in route and opens Phantom's link. **Not yet checked with the real Phantom app.** The Mobile Wallet Adapter test still passes 2 of 2. Build `builds/circe-0.1.1-dapp-store.apk`, versionCode 2, also carries the trophy Mint button.

## 10 Dec, late: dApp Store rejection fixed in 0.1.2

v0.1.0 was rejected: "After selecting 5 coins, the process for joining a 'Public Table' is unclear." Walked as a new player on the virtual device: after the fifth pick the Captain step showed no button until a coin was tapped, and no screen used the listing's words "public table" or said that saving joins it. Fixed: the Captain step says "Tap one of your five" and keeps a grey "Tap a coin to choose your captain" button (dock coins choose the captain too); Review says the five play the week on the public table; the save button reads "Join week N"; Home says "You're in, on the public table. Scoring starts when picks close."; Leagues opens with a Public table row. Checked end to end against the local server as a fresh visitor. Build `builds/circe-0.1.2-dapp-store.apk`, versionCode 3, also carries the Phantom deeplinks and the Mint button. Resubmission text (What's new, description line, notes for the reviewer) is in `store-listing/LISTING.md`.

## 11 Dec: live on the Solana dApp Store

v0.1.2 (versionCode 3) passed review and shows **Live** in the Publisher Portal (Releases); v0.1.0 is Deprecated with the FUN-002 note. A listing-only update (the "To play: …" line in the description, same APK) is started in the portal but shows **Action Needed**: the owner still has to press Continue to mint on Store Listing and approve the wallet, and it goes through review again. Phantom sign-in with the real Phantom app is still unchecked. Store screenshots still show the old labels on the pick and captain screens.

## 11 Dec, late: wallet sign-in broken against production on Android 15+, fixed in 0.1.3

A fresh install of 0.1.2 (arm64 + x86_64 build, release key) on the Android 16 virtual device, against production, as a visitor: Connect wallet opened the Fake Wallet, the approval came back, and circe showed "Connected, not signed in" with "No connection. Check the network and try again." Twice. Cause, read from `dumpsys netpolicy`: Android blocks a background app's network (`blocked=APP_BACKGROUND`, lifted only in the foreground); while the wallet is on screen circe is `procState=LAST` with that block in effect, and circe sent the signature to `/api/wallet/signed-in` the moment the wallet answered. Earlier wallet tests passed only because they ran against a local server through `adb reverse`, and loopback is not blocked. Fix: `finishSignIn` (both Connect wallet and Use Phantom go through it) waits for `AppState` to be active before calling the server. 0.1.3 (versionCode 4), same test with 15 s on the wallet screen: "Connected. It becomes your wallet when you save your first five". No player was created (a held wallet lives in server memory and a cookie only). Screenshots in `evidence/11dec-*`. The live store 0.1.2 still has the bug until 0.1.3 passes review (`store-listing/LISTING.md`).

The Fake Wallet showed "Status: Verification failed" with 0.1.3 too. Cause, read in Solana Mobile's verifier (`digital-asset-links-android`, `URISourceVerifier.java`): it requires the Content-Type of `/.well-known/assetlinks.json` to be exactly `application/json`, and Next served `application/json; charset=UTF-8`, so it threw before comparing the fingerprint. Fixed in `next.config.ts` (0b60c11) and deployed 11 Dec 23:36 UTC (rollback `~/longball-prev-20261211-2336`, image `longball-web:predeploy-20261211-2336`). The Fake Wallet now shows "Status: Verification successful" and logs "App-scoped authorization succeeded for 'xyz.timidan.circe'".

Judge APK: `builds/circe-0.1.3-release.apk`, arm64-v8a and x86_64, 35 MB, SHA-256 `089208c6270ab635e46d1380f5b6706572357eb32b23a0fd807f3001b42a332c`.

## Motion

Added 7 Dec after the owner asked for the kind of animation good React Native apps have. The app was already React Native with Reanimated 4 installed; it simply was not using it. Everything below runs on the UI thread, and Android's "remove animations" setting skips it. Seen frame by frame in recordings of the release build (`evidence/motion-release-build.mp4`).

| What moves                                                                   | Why                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------ |
| Chart lines draw once, left to right; the tint and the race's names follow   | A line arrives the way its prices did      |
| The week's total and each card's points count up                             | A score is something reached               |
| Cards and each pick step rise in, a beat apart                               | The screen reads top to bottom             |
| A pick pops into its place in the dock; a chosen captain pops                | The choice landed                          |
| The tab track's chosen block slides; tab bar icons fill in                   | You moved, the control followed            |
| Buttons shrink under the finger and spring back                              | The tap was felt before the screen answers |
| circe's mark: the ball flies the arc once per launch and lands with a squash | The brand's own shape, played once         |
| An asset opens as a native sheet over the dimmed page                        | It belongs to the screen under it          |

Against Lasseter's principles, as the owner's rule asks:

- **Timing:** press 90 ms in, a spring out; entrances 380 ms, 70 ms apart; counts and line draws about 900 ms.
- **Slow in and slow out:** one curve for entrances and draws (quick away, slow to rest); counts ease out.
- **Anticipation:** the press shrink comes before the action.
- **Follow-through and overlapping action:** springs overshoot and settle; the tint and labels trail the line; card points finish after the total.
- **Staging:** one region moves at a time: total, then cards, then the race.
- **Squash and stretch:** only the mark's ball, on landing.
- **Arcs:** the ball follows the mark's own curve, and the drawn line is tied to it by the arc's true length.
- **Secondary action:** a haptic tick with each pick.
- **Exaggeration:** small on purpose: 4% press, a slight pop.
- **Straight ahead or pose to pose:** pose to pose; every animation is defined by its end state.
- **Appeal:** the mark's flight is the one signature move.
- **Not used:** nothing loops, nothing glows, and no content waits on an animation to exist.

**Sleek (a design tool) was not used.** The owner asked for it, its sign-in link expired unapproved, and on 7 Dec the owner chose to skip it once the motion was in.

## Not verified

- **A wallet that does hold a Seeker Genesis Token or a `.skr` name.** Only the "not held" answer has been seen; I know no holder's address to test the other.
- **A real phone and a real wallet.** The owner tried Phantom on their phone on 8 Dec: it opened and never came back. The wallet layer was replaced the same day (README, "Why not Seeker Connect") with the path circe's website uses with Phantom on that phone. The new path passes the fake-wallet test, including a wallet that refuses one-step sign-in. **It has not yet been tried with Phantom.** Nothing has run on a Seeker or against the Seed Vault wallet.
- **The race chart with real data.** The server has no route for it yet. It was drawn once with sample lines in a development build and looked right; it has never been fed the server's own.
- **Linking a wallet to a player.** The server has no sign-in route yet, so the app checks the signature on the phone and says "Signature checked on this phone". It links nothing until the lead adds the routes; then the fallback in `lib/wallet.ts` goes.
- **Saving a squad from the app on production.** Only done against the local server, to keep test players out of production.
- **A reminder actually ringing.** Only its scheduling was checked. Android may deliver it up to an hour late (no exact-alarm permission).
- **The wallet reports circe as verified** since 11 Dec 23:36 UTC (see "11 Dec, late" above for why it failed before).

## Not started

- Home-screen widget with the week's points.
- SKR (the token). The Genesis Token check and the `.skr` name are in; nothing uses SKR itself yet.
- A release signing key, the GitHub release, the demo video, screenshots in the root README.

## Decisions for the owner

1. **Release key.** Only you can make and hold it. The build is ready for it: `plugins/with-release-signing.js` signs a release with your key when four Gradle properties are set (README, "Sign a release"), proven with a throwaway test key that was then deleted. Without them the build uses Android's debug key, as now. The key must exist before the first GitHub release: the asset-links fingerprint and the dApp Store both depend on it, and changing it later forces every tester to reinstall.
2. **Track.** Seeker or Consumer is decided at submission. As of now the APK is a real native app with the wallet flow working on an emulator; the open risk is real hardware.
3. **Try it on your phone with Phantom.** That is the single most useful check left, and only you can do it.

## Where things are

- **Code:** `/home/timidan/Desktop/longball-seeker`, branch `seeker-app`, a git worktree of circe cut from `redesign`. Only `mobile/` is touched. (The worktree the app first gave the session belongs to the `~/.config` dotfiles repo; nothing was committed there.)
- **Disk:** the machine is at 96% (31 GB free). This work holds about 23 GB: `~/.gradle` 7 GB, `~/Android` 8 GB, `~/.android` 2.4 GB, `mobile/node_modules` with its native build folders 5.3 GB.
- **Toolchain, user level, no sudo:** JDK 17 at `~/.jdks/temurin-17`; Android SDK at `~/Android/Sdk` (platform 37.0, build-tools 37.0.0, NDK 27.1.12297006, CMake, emulator, Android 36 image). Installing it accepted Google's Android SDK licence.
- **Virtual device:** `circe` (Pixel 7, Android 16), with the fake wallet installed.
- **Template:** `expo-kit-minimal` from `npx solana-mobile@latest create`; commit `cf38abc` is the untouched scaffold.
- **Stopped at the end of the session:** the virtual device, Metro and the local circe server. To bring them back: `~/Android/Sdk/emulator/emulator -avd circe -no-window -no-audio &`, then `npm run dev` in `mobile/`, and for a local server the two commands under "From the lead" below, run from this worktree (its `data/dev.db` is seeded: week 1 final, week 2 live, week 3 open).

## From the lead

- Never run `scripts/seed-dev.ts` or a dev server in `/home/timidan/Desktop/longball`: its `data/dev.db` is the lead's. A local server for writes runs from this worktree: `node --env-file=.env.local scripts/seed-dev.ts`, then `DATABASE_FILE=data/dev.db LONGBALL_FIRST_DEADLINE=$(cat data/dev-first-deadline.txt) pnpm dev --port 3220`. This worktree already has its own `.env.local` (copied, not in git) and `node_modules`.
- `GET /api/assets` and trophies are not on production until the owner approves the next deploy. The app falls back to the week's own figures for an asset until then.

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
2. Routes 1 to 4 are built on `redesign`; once deployed, remove the phone-only sign-in fallback in `lib/wallet.ts` and re-run `npm run e2e` against production. 6 to 9 are open.
3. The widget if time allows.
4. Release key, GitHub release, video, README screenshots.
