# circe

A free weekly market game. Pick five from coins, stocks and gold, name a captain, and beat your friends on points.

**Live:** https://circe.timidan.xyz

Built for Long Tail, the Coingecko API hackathon on Solana (Consumer Apps track). Everything here was built from
1 December 2026.

![The landing page](docs/screens/landing.png)

| The week taking picks | Picking on a phone |
| --- | --- |
| ![The dashboard](docs/screens/dashboard.png) | ![The picker](docs/screens/pick-phone.png) |

![A week in play](docs/screens/live-week-rehearsal.png)

The last screenshot is a local rehearsal with seeded test players, so a week in play can be shown before the first
real week ends. The other three are the live site.

## How the game works

1. Each week you pick one asset from each of five lists: a blue-chip coin, a Solana token, a new Solana token, a
   tokenized stock, and gold or a fund.
2. You name a captain, whose points count double, and a backup captain who covers if the captain has no price.
3. Picks close on Sunday at 17:00 UTC, shown in each player's own time zone. For the next seven days each pick is ranked inside its own list by how
   far its price moves. First in a list of ten or more scores 10 and last scores 1; a shorter list has a narrower
   range, and a list with fewer than four assets sits out that week.
4. You play in private leagues with friends: most points over a season, head to head, or last one standing.
5. Winning earns a trophy, never money: the top score of a week or a season, across circe or in a league of three
   or more. A week's top score in a league also wins back a used Captain ×3 for a later week, one spare at most.

It is free. There is no money in or out, and no wallet is needed: a nickname is enough to play.

## How Coingecko API is used

Every list, price and score in the game comes from Coingecko API. The lists are built by published rules, never by
hand, and each list's rule is shown to players in the picker.

| Endpoint | What circe does with it |
| --- | --- |
| `/coins/markets` | Builds the blue-chip list (the 15 largest coins, without stablecoins and wrapped or staked copies), with each coin's 7-day change and sparkline. |
| `/onchain/pools/megafilter` (network `solana`) | Builds both Solana lists from DEX pools. "Solana token": the busiest pools older than 90 days with at least $250,000 of liquidity. "New on Solana": pools 7 to 90 days old with at least $100,000 of liquidity and $50,000 traded in a day, on tokens Coingecko lists. |
| `/onchain/networks/solana/tokens/{address}/info` | Screens every new token before it can be picked: at least 1,000 holders, the top 10 holding 35% or less, and no live mint or freeze authority. |
| `/rwas/markets` | Builds the stock list (the 15 largest tokenized stocks with at least $500,000 traded in a day, leaving out pre-IPO tokens) and the gold-or-fund list (tokenized commodities and unleveraged funds), and prices them. |
| `/simple/price` | Prices every coin every five minutes while a week is open or in play, and fixes the starting price at the deadline and the final price when the week ends. |
| `/onchain/wallets/{address}/balances` (network `solana`) | For a player who linked a wallet, marks the coins in the lists that the wallet already holds ($1 or more), and says how many of their five it holds. Shown only to that player, kept in memory for 10 minutes, never stored. |

How the data drives the game:

- **Scoring is rank, not return.** A pick's points come from where its price move finishes within its own list, so a
  token that doubles and a stock that rises 4% can both come first. That is what lets a tokenized stock, gold and a
  two-month-old Solana token sit in one game.
- **Prices are stored with their time.** A price older than an hour at the deadline is not used: that asset is void
  for the week instead. A week locks only after fresh prices arrive, so an outage delays the lock and never corrupts it.
- **Without an API key** the app still runs on the public API: four lists are built and "New on Solana" stays empty,
  because the pool filter and token data need a paid or Analyst key.

Data is credited wherever it is shown, as "Powered by Coingecko API", linked to Coingecko.

## How Solana is used

1. **Solana onchain data.** Two of the five lists are built from Solana DEX pools and token data: pool age,
   liquidity and volume, holders, and mint and freeze authority.
2. **Wallet sign-in.** A player can link a Solana wallet by signing a message (Wallet Standard on desktop, Mobile
   Wallet Adapter on Android, signing in on one trip to the wallet app, and Phantom's deeplinks from any phone
   browser, iPhone included). Signing is free and sends no transaction. The wallet then signs the player in on any
   device, and a newcomer can connect one first and pick after. Other players never see the address. While picking, the coins the wallet already holds on Solana are
   marked "In your wallet", and the player's result says how many of their five it holds.
3. **Each week is sealed on Solana.** At the deadline the server writes the Merkle root of every entry to Solana as
   a memo transaction, so no squad can be changed or added afterwards. When the week ends it writes a second memo
   with the root of the final standings. Every player can check their own squad against the published root on the
   week page ("Check my squad"), in the browser or by hand, and both transactions link to Solana Explorer. Every
   week shows its steps as a timeline with those two transactions, and the header names the network.

Seals currently go to devnet. The server's seal path was checked there on 3 December 2026 with a memo that marks
itself as a test:
[5hieM3V9…nczv](https://explorer.solana.com/tx/5hieM3V9WCG6d1PGe1ZuGar3KAfVXmsdX2VJ3Lt3DSFCD76nj7ohhcvjWCFtMZk9fJcu7XXHq33PapbeqyV8nczv?cluster=devnet).
The first real seal is written at the first deadline, Sunday 6 December 2026, 17:00 UTC.

## Run it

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

Next.js 16, React 19, Tailwind 4 and TypeScript, with SQLite through Node's built-in `node:sqlite`. There is no
other database or service. [docs/backend.md](docs/backend.md) describes the rules, the scoring, the weekly job, the
seal and the API in full.

A game, not advice.
