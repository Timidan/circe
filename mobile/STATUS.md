# circe for Android: status

Last updated 7 Dec 2026, about 18:15 Lagos time. The session stopped here because its usage limit was reached, part way through the first build.

## Where things are

- **Code:** `/home/timidan/Desktop/longball-seeker`, branch `seeker-app` (a git worktree of circe, cut from `redesign`). Only `mobile/` is touched. The worktree the app first gave this session belongs to the `~/.config` dotfiles repo, so nothing was committed there.
- **Toolchain (user level, no sudo):** JDK 17 at `~/.jdks/temurin-17`; Android SDK at `~/Android/Sdk` (platform 37.0, build-tools 37.0.0, NDK 27.1.12297006, platform-tools, emulator). Installing through Google's CLI accepted the Android SDK licence.
- **Template:** Solana Mobile's `expo-kit-minimal` (Expo SDK 58, React Native 0.88, Seeker Connect over Mobile Wallet Adapter), scaffolded with `npx solana-mobile@latest create`. The untouched scaffold is its own commit, `cf38abc`.

## Done

- App identity: name circe, package `xyz.timidan.circe`, wallet identity `https://circe.timidan.xyz`, circe's mark as icon and splash.
- Geist and Geist Mono built into the APK; colours, formats and icons ported from the web app.
- Written and type-checked, not yet wired into `app/` or run on a device: the lists screen (`features/week/home.tsx`, `features/lists/week-lists.tsx`), the wallet sign-in (`lib/wallet.ts`, `features/me/me.tsx`), the top bar and tab bar (`components/shell.tsx`).
- `SERVER-NEEDS.md`: the routes the lead must add.
- Fake wallet APK downloaded and checked against its release digest: `~/Android/dl/fakewallet/fakewallet-v1-debug.apk`.

## Not done, and not verified

- **No APK exists yet.** The first `assembleRelease` was still compiling when the session stopped (log: `~/Android/dl/gradle-release-1.log`). It builds the template's demo screen, not circe's screens.
- **Connect and sign are not proven.** Nothing has run on an emulator or phone.
- The emulator image is installed (`system-images/android-36/google_apis/x86_64`, finished 18:16), but no virtual device has been created.
- The lists screen has not been seen running. Pick, Your week, Leagues, the rest of Profile, the reminder, the share sheet and the widget are not started.

## From the lead, 7 Dec (after the brief)

- Do not run `scripts/seed-dev.ts` or a dev server in `/home/timidan/Desktop/longball`: its `data/dev.db` is the lead's test database. For a local server that accepts writes, work inside this worktree: `pnpm install`, copy `/home/timidan/Desktop/longball/.env.local` here without printing it, then `node --env-file=.env.local scripts/seed-dev.ts` and `DATABASE_FILE=data/dev.db LONGBALL_FIRST_DEADLINE=$(cat data/dev-first-deadline.txt) pnpm dev --port 3220`. Not done yet.
- `GET /api/assets` and trophies are not on production until the owner approves the next deploy. Read them from that local server until then.

## Next, in order

1. Check the build: `tail ~/Android/dl/gradle-release-1.log`. If it did not finish, run it again (below).
2. Create a virtual device from the Android 36 image, install the APK and the fake wallet, and run `npm run e2e` (the template's own connect, sign message and sign-in test). Keep a screenshot and the log lines as evidence.
3. Wire circe's screens into `app/`: a `(tabs)` layout using `TabBar` from `components/shell.tsx`, with `index` as `HomeScreen` and `me` as `MeScreen`; remove the template's demo screens (`npm run reset-project -- --yes` keeps the wallet wiring).
4. Rebuild, prove connect and sign again through circe's own "Connect wallet", and check the lists against the live API.
5. Then Pick, Your week, Leagues, Profile, and the phone-only features.

## Commands

```bash
export JAVA_HOME=~/.jdks/temurin-17 ANDROID_HOME=~/Android/Sdk PATH=~/.jdks/temurin-17/bin:~/Android/Sdk/platform-tools:$PATH
```

```bash
cd ~/Desktop/longball-seeker/mobile/android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
```

The APK lands at `mobile/android/app/build/outputs/apk/release/app-release.apk`. It is signed with the debug key for now, which installs on any phone but is not accepted by the dApp Store; a release key comes with the submission pack and stays out of git.

To put it on a phone: turn on USB debugging, plug it in, then `adb install -r app-release.apk`.
