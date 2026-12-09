# circe backend

One Next.js server, one SQLite file and one scheduled call. Pages and JSON routes read the database; only the engine talks to Coingecko and Solana.

```
scheduler ── POST /api/tick ──▶ engine ──▶ Coingecko (lists, prices)
                                  │   └──▶ Solana (one memo per round)
                                  ▼
browser ── /api/* ──▶ routes ──▶ SQLite ◀── pages
```

| File | Job |
|---|---|
| `src/lib/config.ts` | The clock (first deadline, round length, season length) and limits |
| `src/lib/db.ts` | SQLite connection, schema, transactions, a movable clock for tests |
| `src/lib/coingecko.ts` | The only HTTP client for Coingecko: cache, one call at a time, retries |
| `src/lib/slots.ts` | Builds the five lists and fetches prices |
| `src/lib/scoring.ts` | Pure scoring: points per list, squad totals under any league's rules, fixtures |
| `src/lib/rounds.ts` | Rounds, lists, squads, lock, settle, tables |
| `src/lib/leagues.ts` | Private leagues: classic, head to head, survivor |
| `src/lib/merkle.ts`, `src/lib/seal.ts` | The round fingerprint, its Solana memo, and proofs |
| `src/lib/engine.ts` | `tick()`: the one job that moves the game forward |
| `src/lib/session.ts`, `src/lib/http.ts` | Players, cookies, device transfer; errors, same-origin check, rate limits |
| `src/lib/views.ts` | What each route sends, and what it must not send before a deadline |
| `src/app/api/**` | The JSON routes below |

## A round

A round is one week, from one Sunday 17:00 UTC to the next. Round 1 starts at the first deadline, 6 December 2026.

| Status | From | What players can do |
|---|---|---|
| `open` | the previous deadline | Save or change a squad. Nobody else's picks leave the server. |
| `live` | its own deadline | Nothing. Squads, places and live points are public. |
| `final` | one week after the deadline | Nothing. Points are fixed. |

Two rounds are in play at any time: the one that is live and the next one, open for picks.

`tick()` does this, in order, each time it is called. Calls queue, so two never overlap.

1. **Lists.** Build the open round's lists if it has none or they are more than 6 hours old. While a list is empty and nobody has entered, ask for it again every 15 minutes, skipping the cache, and fill only the empty list. A failure here is reported and the step carries on.
2. **Prices.** Fetch the current price of every asset in every unfinished round. A round whose prices could not be fetched, or for which fewer than half the coin or tokenized-asset prices came back, is left alone for this step.
3. **Copy.** Save a copy of the database to `data/backups/` once a day and just before each lock and settle, keeping the newest 14.
4. **Lock.** For each open round whose deadline has passed: carry over untouched squads, fix every asset's starting price, count how many squads chose each asset, compute the fingerprint, draw head-to-head fixtures. One transaction.
5. **Settle.** For each live round whose week has ended: fix end prices, score every asset and squad, write every league's results. One transaction.
6. **Seal.** Publish the fingerprint of any locked round that has none on Solana yet.

Lock and settle are guarded by the round's status, so calling `tick()` again, or twice at once, changes nothing.

What happens when something fails:

| Failure | Result |
|---|---|
| Coingecko is down at a deadline, or answers with fewer than half the prices of one kind | The lock waits for the next step that gets prices. Squads still cannot be saved after the deadline, so a late lock is the same for everyone. |
| One asset has no price newer than an hour at the lock | It gets no starting price and is void for the round: a pick on it earns the halfway mark, 5.5. |
| An asset stops being reported during the week | It ends on its last known price. |
| Building next week's lists fails | Reported in the tick's answer; this week's lock and settle still run. |
| The Solana RPC fails or hangs | The seal is retried on the next step. A hung call is dropped after 90 seconds. The lock never waits for it. |

## Lists

Each list is built by a fixed rule, shown to players, and never hand-picked (`SLOT_INFO` in `slots.ts`).

- Until the first squad is saved, a round's lists are replaced whole on each refresh.
- From the first squad on they are **frozen**: nothing is added or removed, so every squad is complete and is ranked within the lists its player chose from. Only notes and listed prices refresh.
- A list that came back empty is asked for again every 15 minutes until someone enters; only that list is filled, so the others do not change under a player who is picking. If it is still empty when the first squad is saved, it is skipped for that round: squads have four picks and nobody is penalised.
- A key appears in one list only.

Without `COINGECKO_API_KEY` the public API is used. It refuses the Solana pool endpoints and the token safety data, so the "Solana token" list falls back to Coingecko's Solana category (the rule text says so) and "New on Solana" stays empty. With a key, both Solana lists ask Coingecko's pool filter (`/onchain/pools/megafilter`) for their rule: "Solana token" for pools over 90 days old with $250,000 of liquidity, "New on Solana" for pools 7 to 90 days old with $100,000 of liquidity and $50,000 traded in a day, skipping any token that also trades in one of the 100 busiest pools over 90 days old (5 pages of 20; if any page fails, "New on Solana" is left empty that time rather than risk an old token passing as new). "New on Solana" then keeps only tokens whose `/onchain/networks/solana/tokens/{address}/info` shows at least 1,000 holders, a top 10 holding 35% or less, and no live mint or freeze authority. Solana copies of blue chips and tokenized stocks or funds are left out by symbol; stock and pre-IPO tokens, bridged, wrapped or staked copies and liquidity-pool tokens by name or Coingecko id. "Stock" leaves out pre-IPO tokens of private companies. "Gold or fund" leaves out leveraged, inverse, bond and cash funds. **The key must be in place, and all five lists non-empty, before the first real squad of a round.**

## Scoring

Points come from where a pick finished within its list, not from how far it moved: evenly spaced from best change to worst, ties sharing places. A list of 10 or more pays 10 down to 1. A smaller list pays a narrower range around 5.5, one point a place (five tokens pay 7.5 down to 3.5), so a thin list cannot decide the week; every list's middle, and so its average, stays 5.5 (`pointsRange` in `scoring.ts`, shown on each pick step). A 4000% week earns the same as any other first place. The +2 bonus for a rarely picked coin needs 8 points, so lists of 5 or fewer cannot pay it.

A squad is scored under each league's own rules, so a player picks once a week.

| Rule | Choices | Default |
|---|---|---|
| `format` | `classic` most points; `h2h` weekly fixtures; `survivor` captain must finish top half | `classic` |
| `captain` | `double` ×2; `confidence` five picks ranked ×5 to ×1; `none` | `double` |
| `vice` | `off`; `fallback` takes the armband if the captain's pick is void; `half` scores ×1.5 as well | `fallback` |
| `chips` | whether chips count in this league | on |
| `differential` | +2 for a pick with 8 points or more that under 10% of the league chose | off |
| `median` | head to head only: an extra result each week against the league's median score | on |
| `lives` | survivor only: failed rounds allowed, 1 to 3 | 2 |

Also built:

- **Chips**, one each per season of four rounds: `triple` (captain ×3) and `shield` (the worst pick is lifted to 5.5). A chip is spent at the lock, not at the save. A week's top league score gives back a `triple` played before that win was known, so a player holds at most one spare (`chipsLeft`, from the `trophies` table). Week N settles as week N+1 locks (the engine locks before it settles), so a week N win counts against a `triple` played up to week N+1 and can be played from week N+2: in a four-week season, wins in weeks 1 and 2 can be used that season.
- **Trophies** (`src/lib/trophies.ts`), written in the settle's own transaction: each week, the top total across circe (three squads or more) and the top league score in each league with three or more members of whom two or more entered; at a season's last week, the top of each such league's table by its own order and the most points across circe. Players level on the top score, to one decimal, share it. No money and no prize: a trophy is shown on the player's profile. Players see chips as boosts named for what they do ("Captain ×3", "Safety net") and the vice-captain as the "backup captain".
- **Carry-over**: a player who does not touch their squad has it entered again, at most twice in a row, without chip or tie-break guess. It is not carried if it would be incomplete for the new lists.
- **Streak**: rounds in a row with a squad the player picked themselves. One carried round is forgiven.
- **Tie-break**: an optional guess at the largest coin's change over the week. Level scores are separated by the closer guess, then the better captain's pick, then the earlier save.
- **Benchmark**: "The favourites", the first asset on each list captained by the largest coin. A solo player has something to beat.
- **Head to head**: round-robin fixtures, 3 for a win and 1 for a draw. With an odd number of players one has a bye, played against the league's average.
- **Survivor**: the captain's pick must finish in the top half of its list, and no asset may be captained twice. A player with no squad loses a life. Nobody can join after the league's first deadline.

Someone who joins a league after a round's deadline starts counting from the next round.

## Players

There are no accounts. A player is a unique nickname plus a random token in an HTTP-only cookie; the database keeps only the token's hash. `POST /api/me/transfer` makes a one-use, 15-minute code that signs the same player in on another device and signs the old one out.

A player may also link a Solana wallet (Sign in with Solana, through any Wallet Standard wallet). The server writes a message with a one-time nonce (`wallet_challenges`, 10 minutes); the wallet signs it; the server checks the ed25519 signature against the address (`src/lib/wallet.ts`). No transaction is sent. A signed-in player gets the wallet linked; a visitor is signed in as the player who owns it, which, like a transfer code, signs the other device out. One wallet belongs to one player. A wallet that proves itself before any player owns it is held for an hour against a cookie (`lb_wallet`, in process memory) and linked when that browser saves its first squad, so a newcomer can connect first and pick after (`settleWallet`, `heldWallet` in `src/lib/session.ts`). On Android the Mobile Wallet Adapter signs in on one trip to the wallet app instead (Sign In With Solana, `solana:signIn`): the server issues a nonce for its host (`signInInput`, kept in `wallet_challenges` as `nonce:<nonce>`), the wallet connects and writes and signs the message in one approval, and `proveSignIn` checks the message names this host and the signing address, spends the nonce and verifies the signature. The adapter keeps no authorization between visits, since a kept one comes back without a signature. A phone browser with no wallet inside it (every iPhone browser) signs in through Phantom's deeplinks instead (`src/lib/phantom.ts`): a connect link, then a signMessage link for the same challenge, with Phantom's replies encrypted to a key made for that one sign-in (NaCl box, `tweetnacl`). Phantom returns to the phone's default browser, so the sign-in in progress is held in process memory for 10 minutes, keyed by a random id in the return path, and spent on use. A cookie (`lb_phantom`, 10 minutes) marks the browser that started, and only that browser finishes: straight away if Phantom returned to it, otherwise when the player switches back to it (the sheet asks `phantomClaim` each time the page is in front again), while the browser Phantom opened only says to go back. A link sent to someone else therefore never changes their browser. The phone wallet's one-trip sign-in waits until the page is in front again before it calls the server, and retries a network failure twice, because the wallet can answer while the browser is still behind it. Other players and the API see only whether a wallet is linked, never its address. For the wallet's own player, the pick page, the dashboard and the week page ask Coingecko's `/onchain/wallets/{address}/balances?networks=solana` (`heldCoins` in `src/lib/wallet.ts`) which list coins it holds, $1 or more each, native SOL counted as `solana`. The answer stays in process memory for 10 minutes and is never written to the database or the Coingecko cache; if Coingecko does not answer in 5 seconds the marks are left out. Stocks and funds are not matched (their keys are RWA ids, not coins).

## Reminders

A signed-in player can turn on deadline reminders for a browser (`/me`, or on the home page after entering). Each tick, after the lock, results and seal, `remind()` in `src/lib/push.ts` sends one push a day before the deadline and one two hours before, only to players with no squad in the open round. A reminder is recorded before it is sent, so a push service that is down never causes repeats. In the last two hours the day-before reminder is marked done rather than sent late.

The push carries no message, so it needs no encryption: just a VAPID token signed with `VAPID_PRIVATE_KEY` for the push service's origin. The browser wakes `public/sw.js`, which reads `/api/round` and shows "Week N closes in X hours". The server only posts to the big browsers' push services (Google, Mozilla, Microsoft, Apple); a 404 or 410 deletes the subscription. Keep the VAPID pair once deployed: a new pair cuts off every signed-up browser. On iPhone, Safari offers notifications only to circe added to the home screen.

## Seal and proof

Each squad has a fingerprint: the SHA-256 of its **sealed text**, a JSON string of the round, player id, five picks, captain, vice-captain, ranking, chip, guess and a random salt. At the lock, the fingerprints of all squads are sorted and hashed pairwise into one root (an unpaired node moves up unchanged). The root and the squad count go on Solana as a memo:

```
circe round 1: 3 squads, root 6aad…5f63
```

The memo is written after the deadline and before any result is known, so it shows that no squad was added or changed afterwards. To check one squad, `GET /api/squads/{id}/proof` and:

1. SHA-256 of `sealed` must equal `leaf`.
2. Starting from `leaf`, hash with each step of `path` as raw bytes (the `left` one first). The result must equal `root`.
3. `root` must be the one in the memo of `transaction`.

The salt, and so the proof, is only released after the deadline. Without `SOLANA_SEAL_KEY` rounds still get a root and proofs; only the memo is missing.

The results are sealed the same way when the week ends. In the settle, each squad's line in the final standings becomes a leaf, `sha256("<squad fingerprint>:<total to one decimal>")` (the total written like `39.0`), and the sorted leaves are hashed into a results root (`results_root`, `results_count`). It is written as a second memo:

```
circe round 1 results: 3 squads, root 9f1c…02ab
```

`GET /api/rounds/{id}` returns each squad's `hash` and `total` once the deadline has passed, and `results_seal` once the week is final, so anyone can rebuild the results root and check it against the memo. Entries prove no squad changed after the deadline; results prove no score changed after the end. Both memos go through one sender in `seal.ts`, retried on later ticks until they land.

## API

JSON in, JSON out. Errors are `{ "error": "a sentence the player can read" }` with a 4xx status. State-changing requests from another origin are refused (403). Bodies are capped at 4 KB.

| Route | Who | Does |
|---|---|---|
| `GET /api/round` | anyone | The open round: deadline, the five lists with their rules (each asset with its last 7 days as `spark`, 42 points at most), and for a signed-in player their squad, chips and streak |
| `POST /api/squad` | player, or a visitor sending `nickname` | Save the squad for the open round. Creates the player on first use, and links a wallet this device proved beforehand (see `signed-in` below) |
| `GET /api/rounds/{id}` | anyone | One round's table. Picks, places, live or final points, what each pick scored (`parts`, and `armband` for the pick that was captain in the end), asset results, benchmark and seal appear after its deadline; `you` marks the caller's own row |
| `GET /api/rounds/{id}/race` | anyone | The round as a race: `x` from the deadline (0) to the end (1), and each squad's points at those times in `runners` (`me` marks the caller's). 404 before the deadline |
| `GET /api/me` | anyone | Who this device is, streak, chips, leagues, trophies and the season so far. `player` is null for a visitor |
| `POST /api/wallet/sign-in` | anyone | Step one of signing in with a Solana wallet in one trip (Sign In With Solana): the fields the wallet writes its message from, with a one-use nonce kept for ten minutes |
| `POST /api/wallet/signed-in` | anyone | Step two: `{ "address", "signedMessage", "signature" }`, the last two base64. Returns `done`: `linked` (wallet added to the signed-in player), `signed-in` (this device is now the player who owns it) or `ready` (nobody owns it yet; it is held for an hour and becomes the wallet of the first squad this device saves) |
| `POST /api/me/transfer` | player | A device-transfer code |
| `POST /api/me/claim` | anyone | Spend a code: `{ "code": "..." }` |
| `POST /api/leagues` | player | Start a league: `{ "name": "...", "rules": { ... } }`. Unknown or invalid rules fall back to defaults |
| `GET /api/leagues/{code}` | anyone | Table and fixtures. `?round=3` picks a round |
| `POST /api/leagues/{code}/join` | player | Join. Joining twice changes nothing |
| `GET /api/squads/{id}/proof` | anyone | The proof above. 404 before the deadline |
| `GET /api/assets?round=1&key=bitcoin` | anyone | One asset of one week's lists, for its panel: name, price, last 7 days, its list's rule and Coingecko note; once the week is scoring, its place in its list, points, move, the list's best and middle, and how many squads picked it `week.path` is its prices through the week so far, 60 points at most |
| `GET /api/health` | anyone | Database up, key present, sealing on, latest round, when prices last came in. A 503 with `problems` when, 15 minutes after it was due, a deadline has not locked, a week has not settled, a seal has not gone out or prices have not refreshed |
| `POST /api/tick` | scheduler | Run the engine. `Authorization: Bearer $TICK_SECRET`. `?rebuild` forces a list refresh that skips the cache |

`POST /api/squad` body:

```json
{
  "nickname": "Ada",
  "picks": { "blue": "bitcoin", "sol": "aave", "new": "claudia-2", "stock": "nvidia", "gold": "gold" },
  "captain": "stock",
  "vice": "blue",
  "ranking": ["new", "stock", "blue", "sol", "gold"],
  "chip": "triple",
  "guess": 1.5
}
```

`picks` needs one key from every list that has assets; `captain` is a slot. Everything after `captain` is optional. `round`, also optional, is the week the picks were made for: a save sent after that week's deadline is refused instead of entering the next week. A save after the deadline, a pick that is not on the list, a chip already played this season and a taken nickname are each refused with their own message.

The address is the right-most `X-Forwarded-For` entry, so the proxy in front must append the client's address. Rate limits, per address unless noted: squad saves 30 a minute, sign-ups 100 an hour (one allowance shared by this route and the pick form), transfer claims 10 an hour; per player: leagues created 10 an hour, joins 30 an hour, transfer codes 5 an hour.

## Data

SQLite, schema in `db.ts` as numbered migrations.

| Table | One row per |
|---|---|
| `players` | player: id, nickname (unique, ignoring case), token hash |
| `transfers` | unspent device-transfer code (hash only) |
| `rounds` | round: times, status, seal root, count and transaction |
| `round_assets` | asset in a round's list: listed, latest, starting and final price; change; points; how many squads chose it; Coingecko's 7-day sparkline at list time |
| `price_points` | asset price per quarter hour through a round, for the week's charts (first price seen in each quarter hour) |
| `squads` | player per round: picks, captain, vice, ranking, chip, guess, salt, fingerprint, points |
| `leagues`, `league_members` | league and membership, with the round each member counts from |
| `fixtures` | head-to-head match in a round |
| `league_scores` | member per settled round: total under the league's rules, match result, survivor outcome |
| `cache` | Coingecko response |
| `push_subscriptions` | browser signed up for reminders: its push service address and player |
| `reminders` | reminder sent: round, player and which one (a day before, two hours before) |

## Configuration

See `.env.example`. `TICK_SECRET` is required in production: without it the tick route refuses every call.

## Running it

The scheduler is any timer that calls the tick route every few minutes. The one in `compose.yaml` calls it at two seconds past every fifth minute on the clock, so a deadline on the hour locks seconds after it:

```bash
curl -fsS -X POST -H "Authorization: Bearer $TICK_SECRET" http://127.0.0.1:3000/api/tick
```

A tick costs two Coingecko calls per unfinished round, four in a normal week, plus about a dozen when lists are rebuilt.

To rehearse a whole round in minutes, give the server its own database and a short clock, then call the tick route by hand as the deadlines pass:

```bash
DATABASE_FILE=data/rehearsal.db LONGBALL_FIRST_DEADLINE=$(($(date +%s) + 600)) LONGBALL_ROUND_SECONDS=900 pnpm dev -p 3211
```

For the seal, run `solana-test-validator`, set `SOLANA_RPC_URL=http://127.0.0.1:8899` and put a funded key in `SOLANA_SEAL_KEY`.

Tests: `pnpm test` runs the scoring rules and one full round (lists, squads, deadline, live table, result, three league formats, carry-over, seal proof) on a database in memory.

## Known limits

- One server, one SQLite file, rate-limit counters in memory. Move to Postgres and shared counters if there are ever two instances.
- If the process dies between sending a memo and storing its signature, the next step sends a second identical memo.
- Lock and settle prices are taken on the first tick after the deadline: seconds late with the compose scheduler, up to one interval late with a timer that is not on the clock.
- The database copies in `data/backups/` are on the same disk as the database. They cover a bad write or a bug, not a lost server.
- Every league is rescored at every settle. Fine for hundreds of leagues; index by round if there are thousands.
- If the scheduler is down past a round's end, that round is locked and settled in the same step at the same prices, and everyone scores 5.5 per pick. Rounds with no lists in the gap are never created.
- Head-to-head pairings come from the current members each round. Someone joining mid-season reshuffles them, so a pair can meet twice before another pair meets once.
- Nicknames may use any alphabet, so a lookalike name (a Cyrillic "А" for a Latin "A") is allowed.
