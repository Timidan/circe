#!/usr/bin/env bash
#
# The wallet flow, end to end: the installed app, on an emulator or phone, against Solana Mobile's fakewallet.
#
#   npm run e2e
#
# It checks the one thing the Seeker track's judges do by hand: Connect wallet opens the wallet, one approval connects
# and signs in, and circe says so. Then the other way: a decline leaves the app disconnected and tells the player.
#
# Needs: one device on adb, circe installed, and fakewallet from
# https://github.com/solana-mobile/mobile-wallet-adapter/releases (fakewallet-v1-debug.apk).
#
# The screen is read with `android layout --no-idle` (Android CLI, in the SDK's cmdline-tools): `uiautomator dump`
# waits for an idle screen, and a screen with a ticking countdown never is one.
set -uo pipefail
cd "$(dirname "$0")/.."

SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
ADB="$SDK/platform-tools/adb"
CLI="$SDK/cmdline-tools/latest/bin/android"
APP="$(node -p "require('./app.json').expo.android.package")"
FW=com.solana.mobilewalletadapter.fakewallet
SNAP="$(mktemp)"
trap 'rm -f "$SNAP"' EXIT
PASS=0; FAIL=0

snap() { "$CLI" layout --no-idle --flat --full 2>/dev/null > "$SNAP"; }
# centre <text> [exact]: the centre of the first node in an app window whose text, label or id matches.
centre() {
  node -e '
    const [file, q, exact] = process.argv.slice(1)
    const nodes = JSON.parse(require("fs").readFileSync(file, "utf8")).filter((w) => w.type === "APPLICATION").flatMap((w) => w.content || [])
    const is = (v) => v != null && (exact ? v === q : v.includes(q))
    const hit = nodes.find((n) => n.center && (is(n.text) || is(n["content-desc"]) || (n["resource-id"] || "").endsWith("/" + q)))
    if (!hit) process.exit(1)
    console.log(hit.center.replace(/[\[\]]/g, "").replace(",", " "))' "$SNAP" "$1" "${2:-}"
}
has()  { centre "$1" "${2:-}" >/dev/null; }
tap()  { local c; snap; c=$(centre "$1" "${2:-}") || return 1; "$ADB" shell -n input tap $c; sleep 1; }
wait_for() { local end=$((SECONDS + ${2:-25})); while [ "$SECONDS" -lt "$end" ]; do snap; has "$1" && return 0; sleep 1; done; return 1; }
ok()   { echo "  PASS   $1"; PASS=$((PASS + 1)); }
bad()  { echo "  FAIL   $1 -- $2"; FAIL=$((FAIL + 1)); }
front() { "$ADB" shell -n am start -n "$APP/.MainActivity" >/dev/null 2>&1; sleep 2; }

# The You tab, with no wallet connected.
baseline() {
  front
  # A card Seeker Connect left over the app after an earlier failure hides everything under it.
  snap; has "Close" exact && tap "Close" exact
  tap "You" exact || return 1
  snap
  if has "Disconnect" exact; then "$ADB" shell -n input swipe 540 1500 540 900 200; tap "Disconnect" exact; fi
  wait_for "Connect wallet" 10
}

echo "=== preflight ==="
[ -x "$ADB" ] && [ -x "$CLI" ] || { echo "adb or the Android CLI is missing under $SDK"; exit 1; }
"$ADB" shell -n pm list packages | grep -q "$FW"  || { echo "fakewallet is not installed"; exit 1; }
"$ADB" shell -n pm list packages | grep -q "$APP" || { echo "$APP is not installed"; exit 1; }
baseline || { echo "could not reach the You tab with no wallet connected"; exit 1; }
echo "  app $APP, wallet $FW, baseline disconnected"

echo "=== connect and sign in ==="
if tap "Connect wallet" exact && wait_for "btn_sign_in" 25 && tap "btn_sign_in"; then
  front
  # One of: checked on this phone (no server route yet), linked, signed in, or held for a newcomer.
  if wait_for "Signature checked on this phone" 6 || has "Linked to" || has "Signed in as" || has "It becomes your wallet"; then
    ok "one approval connects and signs in, and the signature is verified"
  else
    bad "connect and sign in" "the wallet answered but circe shows no verified sign-in"
  fi
else
  bad "connect and sign in" "the wallet's sign-in sheet never appeared"
fi

echo "=== decline ==="
if baseline && tap "Connect wallet" exact && wait_for "btn_decline" 25 && tap "btn_decline"; then
  front; snap
  # Seeker Connect draws its own card over the app after a refusal; close it to read the screen underneath.
  has "Close" exact && tap "Close" exact
  snap
  if has "Disconnect" exact; then bad "decline" "a wallet was connected after a decline"
  elif has "Connect wallet" exact; then ok "a decline leaves circe disconnected"
  else bad "decline" "circe is in an unknown state"; fi
else
  bad "decline" "the wallet's sign-in sheet never appeared"
fi

echo
echo "=== $PASS passed, $FAIL failed ==="
[ "$FAIL" -eq 0 ]
