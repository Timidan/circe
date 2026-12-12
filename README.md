# circe

A free weekly market game for Android, live on the Solana dApp Store. Pick one asset from each of five lists built
from Coingecko data, name a captain, and play your friends on points.

- **Android app:** install the APK from the
  [v0.1.3 release](https://github.com/Timidan/circe/releases/tag/v0.1.3) (arm64 and x86_64, so it runs on a phone or
  an emulator). circe is also on the Solana dApp Store, but the store still serves 0.1.2 until 0.1.3 clears review,
  and 0.1.2 cannot finish a wallet sign-in on Android 15 and later. Use the release APK.
- **Demo video (68 s):** https://youtu.be/26fLDzgIfu0
- **Web:** https://circe.timidan.xyz, the same game on the same server.

Built for Long Tail, the Coingecko API hackathon on Solana, Seeker Mobile Apps track. Everything here was built from
1 December 2026. The app started from Solana Mobile's `expo-kit-minimal` template (`npx solana-mobile@latest create`);
commit `cf38abc` is the untouched scaffold. Its own README, [mobile/README.md](mobile/README.md), covers the app in
detail.

| Home | Picking | A week in play | Wallet and reminders |
| --- | --- | --- | --- |
| ![Home](mobile/store-listing/1-home.png) | ![Picking](mobile/store-listing/2-pick.png) | ![Week 1](mobile/store-listing/3-week.png) | ![You](mobile/store-listing/5-you.png) |

The release build on an Android emulator against the live server, 10 December 2026: week 1's real players, prices and
seal.

## Try it

1. On an Android phone or emulator, install Solana Mobile's
   [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases), or use a Seeker or any wallet that
   supports Mobile Wallet Adapter.
2. Install the circe APK from the [v0.1.3 release](https://github.com/Timidan/circe/releases/tag/v0.1.3) and open it.
3. **Connect the wallet:** You, then **Connect wallet**. The wallet asks you to sign in once; signing sends no
   transaction and costs nothing. Connected before you have played, the wallet becomes yours when you join the week.
4. **Play:** Pick, choose one asset from each list, tap one to make it your captain, enter a nickname and tap
   **Join week N**. This is the real game on the live server.
5. **Seeker leagues:** Leagues, start a league and tick **Seeker owners only**: every member's wallet must then hold a
   Seeker Genesis Token.

## How the game works

1. Each week you pick one asset from each of five lists: a blue-chip coin, a Solana token, a new Solana token, a
   tokenized stock, and gold or a fund.
2. You name a captain, whose points count double, and a backup captain who covers if the captain has no price.
3. Picks close on Sunday at 17:00 UTC. For the next seven days each pick is ranked inside its own list by how far its
   price moves. First in a list of ten or more scores 10 and last scores 1; a shorter list has a narrower range, and a
   list with fewer than four assets sits out that week.
4. You play in private leagues with friends: most points over a season, head to head, or last one standing.
5. Winning earns a trophy, never money: the top score of a week or a season, across circe or in a league of three or
   more. The winner can mint it to their wallet. A week's top score in a league also wins back a used Captain ×3.

It is free. There is no money in or out, and no wallet is needed: a nickname is enough to play.

## How Coingecko API is used

Every list, price and score comes from Coingecko API. The lists are built by published rules, never by hand, and each
list's rule is shown to players under "How this list is made". The app holds no API key: it talks only to circe's
server, which is the only thing that calls Coingecko.

| Endpoint | What circe does with it |
| --- | --- |
| `/coins/markets` | Builds the blue-chip list (the 15 largest coins, without stablecoins and wrapped or staked copies), with each coin's 7-day change and sparkline. |
| `/onchain/pools/megafilter` (network `solana`) | Builds both Solana lists from DEX pools. "Solana token": the busiest pools older than 90 days with at least $250,000 of liquidity. "New on Solana": pools 7 to 90 days old with at least $100,000 of liquidity and $50,000 traded in a day, on tokens Coingecko lists. |
| `/onchain/networks/solana/tokens/{address}/info` | Screens every new token before it can be picked: at least 1,000 holders, the top 10 holding 35% or less, not flagged as a honeypot, and, where Coingecko has checked, nobody able to mint more or freeze wallets. |
| `/rwas/markets` | Builds the stock list (the 15 largest tokenized stocks with at least $500,000 traded in a day, leaving out pre-IPO tokens) and the gold-or-fund list (tokenized commodities and unleveraged funds), and prices them. |
| `/simple/price` | Prices every coin every five minutes while a week is open or in play, and fixes the starting price at the deadline and the final price when the week ends. |
| `/coins/{id}`, `/coins/{id}/market_chart`, `/onchain/networks/solana/tokens/{address}/pools` | An asset's sheet in the app: market value, 24-hour and 30-day moves, a 30-day chart, and a Solana token's top pool. |
| `/search/trending`, `/onchain/networks/solana/trending_pools` | Marks the assets trending on Coingecko right now, in the lists and on each asset's sheet. |
| `/onchain/wallets/{address}/balances` (network `solana`) | For a player who linked a wallet, marks the coins in the lists that the wallet already holds ($1 or more). Shown only to that player, kept in memory for 10 minutes, never stored. |

How the data drives the game:

- **Scoring is rank, not return.** A pick's points come from where its price move finishes within its own list, so a
  token that doubles and a stock that rises 4% can both come first. That is what lets a tokenized stock, gold and a
  two-month-old Solana token sit in one game.
- **Prices are stored with their time.** A price older than an hour at the deadline is not used: that asset is void
  for the week instead. A week locks only after fresh prices arrive, so an outage delays the lock and never corrupts it.
- **Without an API key** the server still runs on the public API: four lists are built and "New on Solana" stays
  empty, because the pool filter and token data need a paid or Analyst key.

Data is credited wherever it is shown, as "Powered by Coingecko API", linked to Coingecko. Points and lists are worked
out by circe, and the app says so beside the credit.

## How Solana Mobile is used

- **Mobile Wallet Adapter.** "Connect wallet" signs in with one approval in the wallet app (Sign In With Solana),
  through `@solana-mobile/mobile-wallet-adapter-protocol`. The app checks the signed message and the ed25519 signature
  itself, then the server checks them again and links the wallet to the player. A wallet that cannot sign in in one
  step is asked to sign the same message in the same visit. Nothing is sent and nothing is paid.
- **Phantom.** Phantom users also get **Use Phantom**, which goes through Phantom's own deeplinks, the route circe's
  website uses on phones.
- **Seeker.** Leagues can be for Seeker owners only: the server refuses anyone whose wallet holds no Seeker Genesis
  Token. With a wallet connected, the You screen shows whether it holds one and its `.skr` name in place of the
  address, read from mainnet with Solana Mobile's own packages.
- **Reminders.** The phone reminds you a day and two hours before picks close (unless your five are in), and checks in
  halfway through a live week and six hours before it ends. Both are opt-in, on the You screen.
- **Solana dApp Store.** circe is published there. 0.1.0 was turned back by review because joining the week's public
  table after the fifth pick was unclear; 0.1.2 fixed that and passed. The APK linked above is 0.1.3, which also
  fixes wallet sign-in on Android 15 and later (the app now sends the signature only once it is back in front).

## How Solana is used beyond the phone

1. **Solana onchain data.** Two of the five lists are built from Solana DEX pools and token data: pool age, liquidity
   and volume, holders, and mint and freeze authority.
2. **Each week is sealed on Solana.** At the deadline the server writes the Merkle root of every entry to Solana as a
   memo transaction, so no squad can be changed or added afterwards. When the week ends it writes a second memo with
   the root of the final standings. Both transactions link to Solana Explorer from the week's screen, and on the website
   every player can check their own squad against the published root ("Check my squad").
3. **Trophies.** A trophy's winner can mint it to their own wallet as a Metaplex Core asset. The server's key pays;
   the player is never asked to sign a transaction.

Seals and trophies go to devnet. Week 1's entries were sealed at its deadline, 6 December 2026 17:00 UTC.

## Run it

To build the Android app, see [mobile/README.md](mobile/README.md). To run the server it talks to:

You need Node 22.18 or newer and pnpm (`corepack enable` provides it).

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Then build this week's lists once. In development the tick needs no secret:

```bash
curl -X POST http://localhost:3000/api/tick
```

Open http://localhost:3000. Without an API key the tick takes about a minute, because the public API allows only a
few calls a minute. With `COINGECKO_API_KEY` set in `.env.local` (a paid or hackathon Analyst key) it takes seconds
and builds all five lists.

Everything else in `.env.example` is optional when running locally: sealing needs a funded Solana key, and
reminders need a push key pair. Each variable is explained in that file.

To see every screen with a week already in play, seed a development database with made-up players and run against it:

```bash
node scripts/seed-dev.ts
DATABASE_FILE=data/dev.db LONGBALL_FIRST_DEADLINE=$(cat data/dev-first-deadline.txt) pnpm dev
```

### Tests

```bash
pnpm test
```

The tests run a whole week on a database in memory with a fixed price table: lists, entries, the deadline, live
scores, the result, the three league formats, the seal and the reminders.

### Deploy

`Dockerfile` and `compose.yaml` run the site and a second small container that calls the tick every five minutes, on the clock.
The site keeps its data in one SQLite file under `./data`, with a copy each day and before every deadline and result in `./data/backups`.

## How it is built

The app: Expo SDK 58 and React Native 0.88 from Solana Mobile's template, TypeScript, built locally with Gradle (no
EAS). The server: Next.js 16, React 19, Tailwind 4 and TypeScript, with SQLite through Node's built-in `node:sqlite`.
There is no other database or service. [docs/backend.md](docs/backend.md) describes the rules, the scoring, the weekly job, the
seal and the API in full.

A game, not advice.
