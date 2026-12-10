# What the Android app needs from the server

For the lead session. The app holds no Coingecko key and calls only `https://circe.timidan.xyz/api/*`. It sends `Origin: <the server's own origin>` on every request and keeps the `lb_player` cookie in Android's cookie store, so the existing JSON routes work as they are. Everything below is missing today. Each item names the server code that already does the work, so a route is a thin wrapper.

Order is the order the app is blocked: 1 and 2 first.

10 Dec: 1 to 4 and the root config in 5 are built on the lead's `redesign` branch (2918f2d, e3d2a4a) and not yet deployed; sign-out is not built; `assetlinks.json` waits for the release key. 6 to 9 were added on 10 Dec, by this session at the owner's request, on `seeker-app` (578cfbc): `GET /api/wallet/holdings`, `change_24h` on `/api/round` and a live week's `/api/rounds/{id}` (in percent, from the stored quarter-hour prices rather than a new Coingecko call), `GET /api/market/trending` (shape `{ trending: { key: "coingecko" | "solana" } }`) and `GET /api/assets/market?round=&key=` (instead of the `/api/assets/{key}/market` asked for below). Not deployed.

## 1. Wallet sign-in over JSON (blocks the track's "connect and sign" against the real server)

The app signs in on one trip to the wallet over Mobile Wallet Adapter (`authorize` with `sign_in_payload`, Sign In With Solana): the wallet connects and signs in one approval, with the same library and settings as the website on Android. It is the same flow `walletSignIn` and `walletSignedIn` in `src/app/actions.ts` already serve to the phone browser.

### `POST /api/wallet/sign-in`

No body. Wraps `signInInput(host)` with the same limit as `walletSignIn` (`signin:<address>`, 30 per 10 minutes).

```json
{
  "domain": "circe.timidan.xyz",
  "statement": "Sign in to circe with this wallet. Signing is free and sends no transaction.",
  "uri": "https://circe.timidan.xyz",
  "version": "1",
  "nonce": "9f2c…",
  "issuedAt": "2026-12-07T16:40:00.000Z"
}
```

The app passes these fields to the wallet unchanged, so the message's first line is `<domain> wants you to sign in with your Solana account:` as `proveSignIn` expects.

### `POST /api/wallet/signed-in`

```json
{
  "address": "<base58>",
  "signedMessage": "<base64 of the message bytes the wallet signed>",
  "signature": "<base64, 64 bytes>"
}
```

Wraps `settleWallet(proveSignIn(address, signedMessage, signature))`, as `walletSignedIn` does. It sets `lb_player` (wallet already owned: this phone is signed in as that player) or `lb_wallet` (nobody owns it yet: held for an hour).

```json
{ "done": "linked", "nickname": "Ada" }
```

`done` is `linked` (a signed-in player got the wallet linked), `signed-in` (this phone is now the player who owns the wallet) or `ready` (held for a newcomer; `nickname` is `""`). Errors keep the usual shape, `{ "error": "…" }`, with the statuses `proveSignIn` and `linkWallet` already throw: 410 expired nonce, 401 wrong message or signature, 409 wallet linked to another player.

### `POST /api/squad` must link a held wallet

The form action `save` links `heldWallet()` to a player it creates and then calls `dropHeldWallet()`. The JSON route does not, so a newcomer who connects in the app and then saves their first five ends up with no wallet. Please do the same in `src/app/api/squad/route.ts` when it creates a player.

## 2. The week's race and each pick's week (blocks "Your week")

### `GET /api/rounds/{id}/race`

`raceOf(round, list, mySquadId)` from `src/lib/views.ts`, where `mySquadId` is the cookie's player's squad in that round, if any. 404 while the round is open.

```json
{
  "x": [0, 0.012, 0.024],
  "runners": [{ "id": "<squad id>", "name": "Chidi", "values": [27.5, 27.9, 28.4], "total": 49.8, "me": false }]
}
```

`x` runs 0 to 1 across the week; `name` is the nickname (the app writes "You" for `me`).

### `week.path` on `GET /api/assets?round=&key=`

Add `path: number[] | null` to the `week` object: the asset's prices through that week (`pricePaths(round.id, round.starts_at).get(key)`), thinned to 60 points at most. The token card draws it once the week is scoring, the way `Card.scoring.path` does on the web. Five calls per screen, one per pick.

### `you` and `parts` on `GET /api/rounds/{id}`

Add `you: true` to the table row of the cookie's player (after the deadline). Today the app matches rows by nickname.

Add `parts` to each table row after the deadline: what each pick scored under circe's own rules, from `squadScore(s, points).parts`.

```json
{ "parts": { "blue": { "points": 7.4, "times": 2, "bonus": 0, "void": false } }, "armband": "blue" }
```

`armband` is the slot that actually wore it (`squadScore(...).captain`), which is the backup when the captain had no price. Without this a token card shows its list points times ×2 or ×3 and cannot show the safety net or a backup taking over; the total above the cards is already the server's.

## 3. Sparklines in the lists (the lists and pick screens are plainer without it)

### `spark` on `GET /api/round`

Add `spark: number[] | null` to each asset in `lists[].assets`: Coingecko's 7-day sparkline already stored in `round_assets.spark`, thinned to 42 points at most (55 assets, so about 2,300 numbers). Without it the app has to call `/api/assets` once per row to draw the "Last 7 days" column.

## 4. Profile

### `trophies` and `season` on `GET /api/me`

For a signed-in player:

```json
{
  "trophies": [{ "round": 1, "league": "Office league", "kind": "week", "points": 49.8 }],
  "season": {
    "season": 1,
    "started": 2,
    "of": 4,
    "played": 2,
    "total": 88.1,
    "best": { "week": 1, "total": 49.8 },
    "captain": { "week": 1, "symbol": "SOL", "points": 20 }
  }
}
```

`trophies` from `trophiesOf(player.id)` (`league` null for the circe-wide trophy), `season` from `seasonSoFar(player.id)`, null before the first deadline.

### `POST /api/me/sign-out` (only if the web gets one too)

The cookie is HTTP-only, so the app cannot drop it itself. A route that clears `lb_player` lets "Sign out on this phone" exist. Skip it if the product has no sign-out; moving to another phone already signs this one out.

## 5. Later, not blocking

- **`/.well-known/assetlinks.json` (wanted before submission).** Wallets check that the app asking to connect really belongs to the site it names. Solana Mobile's fake wallet shows "Status: Verification failed" for circe today, and a real wallet may show a warning in the same place. The file must name package `xyz.timidan.circe` and the SHA-256 of the release signing certificate, with relation `delegate_permission/common.handle_all_urls`. The same file lets `https://circe.timidan.xyz/l/{code}` and `/s/{id}` open in the app. I will write the fingerprint here once the release key exists (it does not yet: builds so far are signed with Android's debug key).
- **Root config before `seeker-app` is merged** (this session may not edit root config): add `"mobile/**"` to `globalIgnores` in `eslint.config.mjs`, `"mobile"` to `exclude` in `tsconfig.json`, and `mobile` to `.dockerignore`.

## 6. Wallet holdings on Pick ("In your wallet")

### `GET /api/wallet/holdings`

Wraps `heldCoins(player.wallet)` in `src/lib/wallet.ts`, which already calls Coingecko's `GET /onchain/wallets/{address}/balances?networks=solana` (in-memory 10-minute cache, never written to SQLite). Returns `{ "held": [] }` when the player has no linked wallet or Coingecko does not answer in time. Only ever returns holdings for the cookie's own player.

```json
{
  "held": ["solana", "jupiter-exchange-solana", "bonk"]
}
```

Lets Pick subtly label coins the player already holds on Solana ("In your wallet") without storing balances or calling Coingecko from the phone.

## 7. Daily 24-hour movers and live-week daily shifts

### `change_24h` on `GET /api/round` and `GET /api/rounds/{id}`

- On `GET /api/round` (`lists[].assets[]`): add `change_24h: number | null` (percentage, e.g. `-4.12`), `volume_24h: number | null`, and `market_cap: number | null`. Coingecko's `GET /coins/markets` and `GET /rwas/markets`, which `src/lib/slots.ts` already calls, return these fields. `prices()` calls `GET /simple/price` without `include_24hr_change` today; adding `&include_24hr_change=true` to that same call returns the 24-hour change for coins with no extra request.
- On `GET /api/rounds/{id}` (`assets[]`): add `change_24h: number | null` (fractional move over the last 24 hours, computed from `price_points` at `now - 86400` vs `price_now`, or null in the first 24 hours of a week).

```json
{
  "slot": "sol",
  "key": "jupiter-exchange-solana",
  "change": 0.084,
  "change_24h": 0.041,
  "points": 8.7
}
```

Lets the Week screen's `All 5 lists` tab switch between "This week" and "Today (24h)" so players checking in mid-week immediately see what moved today, not just since Sunday.

## 8. Coingecko market and on-chain pool detail for the Asset sheet

### `GET /api/assets/{key}/market`

On-demand, server-cached (10 minutes in SQLite `cache`) market context for one asset in an active round, returning only the fields that apply to its kind:

- Blue-chip coins: Coingecko `GET /coins/{id}?localization=false&tickers=false&community_data=false&developer_data=false` and `GET /coins/{id}/market_chart?vs_currency=usd&days=30` (thinned to 60 points).
- Solana & New on Solana tokens: Coingecko `GET /onchain/networks/solana/tokens/{mint}/pools` (top pool's DEX name, 24h buys/sells, unique buyers/sellers, liquidity USD) and `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?limit=168` (thinned to 60 points).
- Tokenized stocks & gold/funds: Coingecko `GET /rwas/markets?ids={ref}&per_page=1&price_change_percentage=24h,7d,30d`.

```json
{
  "key": "jupiter-exchange-solana",
  "change_24h": 4.12,
  "change_30d": 18.4,
  "volume_24h": 48200000,
  "market_cap": 1120000000,
  "ath_change_pct": -64.2,
  "chart_30d": [0.71, 0.74, 0.82],
  "solana_pool": {
    "dex": "Raydium",
    "liquidity_usd": 14200000,
    "buys_24h": 18420,
    "sells_24h": 15110
  }
}
```

Gives the Asset sheet a 30-day price chart and live Solana DEX buy/sell activity directly from Coingecko's Onchain API.

## 9. Coingecko trending overlap and global market context

### `GET /api/market/pulse`

Cached 15 minutes in SQLite `cache`. Wraps Coingecko's `GET /global` and `GET /search/trending` and intersects trending coin IDs against the active round's asset keys.

```json
{
  "market_cap_change_24h": -2.14,
  "btc_dominance": 56.8,
  "trending_keys": ["solana", "hyperliquid"]
}
```

Lets Pick label assets that are currently trending on Coingecko ("Trending on Coingecko") without exposing any Coingecko key to the phone.

## What already works, for reference

| Screen                  | Routes used                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| This week's lists, Pick | `GET /api/round`, `POST /api/squad`                                                            |
| Your week               | `GET /api/rounds/{id}` (table, assets, both seals), `GET /api/assets`                          |
| Leagues                 | `GET /api/me`, `POST /api/leagues`, `GET /api/leagues/{code}`, `POST /api/leagues/{code}/join` |
| Profile                 | `GET /api/me`, `POST /api/me/transfer`, `POST /api/me/claim`                                   |
| Proof                   | `GET /api/squads/{id}/proof`                                                                   |
