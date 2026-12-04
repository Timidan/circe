import Link from "next/link";
import { connection } from "next/server";
import type { CSSProperties, ReactNode } from "react";
import { Countdown } from "@/components/countdown";
import { Explainer, PlayInView } from "@/components/explainer";
import { Flash } from "@/components/flash";
import { FlipClock } from "@/components/flip-clock";
import { Flow } from "@/components/flow";
import { Icon } from "@/components/icons";
import { LiveRefresh } from "@/components/live";
import { LocalTime } from "@/components/local-time";
import { Logo } from "@/components/logo";
import { RollingPick } from "@/components/rolling-pick";
import { Ticker } from "@/components/ticker";
import { Tabs } from "@/components/tabs";
import { Attribution, button, Change, Coin, Disclaimer, logo, SolanaMark, Spark } from "@/components/ui";
import { SLOT_SHORT } from "@/components/week-lists";
import { now } from "@/lib/db";
import { ensureRound, getRound, openRoundId, roundAssets, squads, table, type Round, type RoundAsset } from "@/lib/rounds";
import { MIN_LIST, SLOTS } from "@/lib/scoring";
import { explorerUrl } from "@/lib/seal";
import { short } from "@/lib/time";
import { latestRound } from "@/lib/views";

// The front door: what the game is, the week as it stands, and the way in. Picking happens in the app.

const rise = (d: number) => ({ "--d": `${d}s` }) as CSSProperties;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const anyOf = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
// For the headline's rolling pick: up to four from a list, leading with names a newcomer already knows when the
// week has them, and only names short enough to sit on one line of the headline.
const KNOWN = ["BTC", "ETH", "SOL", "DOGE", "NVDA", "TSLA", "AAPL", "XAU", "XAG"];
const known = (a: RoundAsset) => (KNOWN.includes(a.symbol) ? KNOWN.indexOf(a.symbol) : KNOWN.length);
const rollable = (list: RoundAsset[]) => list.filter((a) => a.name.length <= 12).sort((a, b) => known(a) - known(b)).slice(0, 4);

/** The one next step: into the app. Full width on phones, sized to its words from there up. */
function OpenApp() {
  return (
    <Link href="/app" className={`${button.primary} sm:w-auto sm:min-w-60`}>
      Open app
    </Link>
  );
}

export default async function Landing() {
  await connection(); // the clock, the counts and the prices depend on the time of the request
  const open = ensureRound(openRoundId());
  const latest = latestRound(open);
  const live = latest.id !== open.id && latest.status === "live" ? latest : undefined;
  const assets = roundAssets(open.id);
  const bySlot = SLOTS.map((slot) => assets.filter((a) => a.slot === slot));
  // A list under MIN_LIST assets sits out the week, as it does in the picker.
  const lists = bySlot.filter((l) => l.length >= MIN_LIST);
  // The explainer picks a real coin from each of this week's lists, a different one on each visit.
  const coins = bySlot.filter((l) => l.length).map((l) => anyOf(l)).map((a) => ({ name: a.name, image: a.image, solana: a.slot === "sol" || a.slot === "new" }));
  const entered = squads(open.id);
  // The headline rolls through real picks: a coin, a stock, a metal, and round again.
  const kinds = [[...bySlot[SLOTS.indexOf("blue")], ...bySlot[SLOTS.indexOf("sol")]], bySlot[SLOTS.indexOf("stock")], bySlot[SLOTS.indexOf("gold")]].map(rollable);
  const turns = Math.max(...kinds.map((k) => k.length));
  const picks = Array.from({ length: turns }, (_, turn) => kinds.filter((k) => k.length).map((k) => k[turn % k.length]))
    .flat()
    .map((a) => ({ name: a.name, image: a.image ? logo(a.image, 128) : null }));

  return (
    <>
      <LiveRefresh seconds={60} />
      <Ticker />
      <header className="sticky top-0 z-20 border-b border-line bg-night">
        <div className="shell flex h-16 items-center justify-between">
          <Link href="/" className="flex min-h-11 items-center">
            <Logo />
          </Link>
          <Link href="/app" className={button.secondary}>
            Open app
          </Link>
        </div>
      </header>

      <main>
        <div className="shell">
          {/* The first screen is one box with a current along its foot. On a wide screen the week's card sits in the
              box's top right corner, a step lighter; on a phone the card follows the box. */}
          <section className="grid grid-cols-1 gap-4 pt-4 [--card:clamp(30.25rem,31vw,40rem)] lg:grid-cols-[minmax(0,1fr)_var(--card)] lg:gap-0 lg:pt-6">
            <div className="relative isolate overflow-hidden rounded-[28px] bg-pitch lg:col-span-2 lg:col-start-1 lg:row-start-1">
              <Flow />
              {/* The foot of the box is left empty: that is where the current runs. */}
              <div className="@container px-6 pt-8 pb-44 sm:px-10 sm:pt-11 lg:w-[calc(100%-var(--card))] lg:pr-6 lg:pl-11">
                {/* The type is sized from the column it sits in: the widest line, "coins, stocks, gold.", is 7.8 times
                    the type size, so one 8.3th of the column always leaves it room, on any screen. */}
                <h1 className="rise display text-[length:clamp(28px,calc(100cqi/8.3),112px)]" style={rise(0)}>
                  Pick five from{" "}
                  <RollingPick words="coins, stocks, gold." spoken="coins, stocks and gold." picks={picks} />
                  <span className="text-volt">Beat your friends.</span>
                </h1>
                <p className="rise mt-5 text-[17px] text-pretty text-soft lg:text-[20px]" style={rise(0.08)}>
                  A free weekly game. No wallet needed.
                </p>
                <div className="rise mt-8 flex items-center gap-3" style={rise(0.16)}>
                  <OpenApp />
                  <a href="#how" className={`${button.link} shrink-0 px-3`}>
                    How it works
                    <Icon name="down" size={18} />
                  </a>
                </div>
              </div>
            </div>
            <ThisWeek
              round={open}
              lists={lists}
              players={entered.length}
              className="lg:relative lg:col-start-2 lg:row-start-1 lg:mt-11 lg:mr-11 lg:mb-40 lg:w-auto lg:max-w-none lg:self-start lg:[--color-line:#2e2e2e] lg:[--color-pitch:var(--color-raised)]"
            />
          </section>

          <section id="how" aria-labelledby="how-title" className="mt-12 scroll-mt-24">
            <h2 id="how-title" className="text-[22px] font-semibold">
              How it works
            </h2>
            <div className="mt-3">
              <Explainer coins={coins} deadline={open.starts_at} />
            </div>
          </section>

          <section aria-labelledby="so-far" className="mt-12">
            <h2 id="so-far" className="text-[22px] font-semibold">
              The game so far
            </h2>
            {/* The cards' pictures wait for a script to say they are on screen. Without scripts, show them as they end. */}
            <noscript>
              <style>{".sf-a, .si { animation: none !important; }"}</style>
            </noscript>
            <PlayInView className="mt-3 grid auto-rows-fr grid-cols-2 gap-2 lg:auto-rows-auto lg:grid-cols-4">
              <Players round={open} names={entered.map((s) => s.nickname)} live={live} />
              <InPlay lists={lists} />
              <Leader latest={latest} open={open} />
              <Seals open={open} />
            </PlayInView>
          </section>

          <section aria-labelledby="closes" className="card mt-12 flex flex-col items-center px-5 py-10 text-center lg:py-14">
            <h2 id="closes" className="text-[22px] font-semibold">
              Week {open.id} closes in
            </h2>
            <FlipClock until={open.starts_at} from={now()} className="mt-4 text-[40px] sm:text-[56px] lg:text-[72px]" />
            <div className="mt-8 flex w-full justify-center">
              <OpenApp />
            </div>
          </section>
        </div>
      </main>

      <footer className="shell mt-16">
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-line py-6 text-[13px] text-soft">
          <p>
            <Disclaimer />
          </p>
          <Link href="/app" className="flex min-h-11 items-center font-semibold text-chalk">
            Open app
          </Link>
        </div>
      </footer>
    </>
  );
}

/** The week taking picks, live: the clock to its deadline, who is in, and each list's top three movers, a tab per list. */
function ThisWeek({ round, lists, players, className = "" }: { round: Round; lists: RoundAsset[][]; players: number; className?: string }) {
  return (
    // Capped at the desktop column's width, so on a tablet the rows do not stretch their names away from their numbers.
    <section aria-labelledby="this-week" className={`rise card w-full max-w-[440px] p-5 ${className}`} style={rise(0.24)}>
      <h2 id="this-week" className="text-[15px] text-soft">
        Week {round.id} closes in
      </h2>
      <Countdown until={round.starts_at} from={now()} className="display block text-[44px] whitespace-nowrap lg:text-[52px]" />
      <p className="mt-1 text-[15px]">{players ? `${plural(players, "player")} in` : "Nobody in yet"}</p>
      {lists.length ? (
        <Tabs
          compact
          label="This week's lists"
          className="mt-5"
          tabs={lists.map((list) => {
            const slot = list[0].slot;
            // A copy: the lists keep their order for the rest of the page. Unpriced assets go last.
            const top = [...list].sort((a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity)).slice(0, 3);
            return {
              id: slot,
              label: SLOT_SHORT[slot],
              panel: (
                // Every list has at least three, so each panel is the same height and the card holds still between tabs.
                <>
                <p className="pb-1.5 text-right text-[13px] text-soft">Top movers, last 7 days</p>
                <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto_5.5rem] gap-x-3">
                  {top.map((a) => (
                    <li key={a.key} className="col-span-4 grid h-14 grid-cols-subgrid items-center border-t border-line">
                      <Coin src={a.image} name={a.name} size={28} solana={slot === "sol" || slot === "new"} />
                      <span className="min-w-0">
                        <span className="mono block truncate text-[14px] font-semibold">${a.symbol}</span>
                        <span className="block truncate text-[13px] text-soft">{a.name}</span>
                      </span>
                      <Spark values={a.spark ? (JSON.parse(a.spark) as number[]) : null} width={56} height={20} className="max-[359px]:hidden" />
                      <Change value={a.change_7d} className="col-start-4 text-right text-[14px]" />
                    </li>
                  ))}
                </ul>
                </>
              ),
            };
          })}
        />
      ) : (
        <p className="mt-5 border-t border-line pt-3 text-[15px] text-soft">Lists being prepared</p>
      )}
      {/* The credit sits under the prices it covers, as Coingecko's attribution guide asks. */}
      <p className="mt-3 text-[13px] text-soft">
        <Attribution />
      </p>
    </section>
  );
}

/**
 * A fact from the game, shown at its real value from the first frame: a number counting up would say "0 players" or
 * a wrong score for a moment, beside the true one elsewhere on the page. It flashes when a refresh changes it.
 */
function Tally({ n }: { n: number }) {
  return <Flash value={n}>{n}</Flash>;
}

/** Empty places, while there is nothing to show yet. */

/**
 * One figure from the game: the number, what it counts, a picture of it, and where it comes from. The four cards share
 * rows (subgrid), so their numbers, labels, pictures and sources line up and the cards stay one height. Each card's
 * picture plays once as it comes into view (`.sf-a` in globals.css), a beat after the card before.
 */
type StatKind = "players" | "assets" | "leader" | "starts" | "seals";

/**
 * A card's own icon, in the navbar icons' line. The violet part replays one small action that says what the card
 * counts: a player joining, a coin landing on the stack, the cup lifted, the day dropping onto the calendar, the tick
 * drawn onto the seal.
 */
function StatIcon({ kind, day }: { kind: StatKind; day?: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-[clamp(30px,24cqi,48px)] shrink-0 overflow-visible text-soft"
    >
      {kind === "players" && (
        <>
          <circle cx="9" cy="8" r="3.25" />
          <path d="M3 19.5c1-3.4 3.2-5.2 6-5.2s5 1.8 6 5.2" />
          <g className="si si-join text-volt">
            <circle cx="17.5" cy="9" r="2.5" />
            <path d="M17.6 13.7c2 .4 3.4 1.9 4 4.3" />
          </g>
        </>
      )}
      {kind === "assets" && (
        <>
          <path d="M5 15.8V18c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-2.2" />
          <path d="M5 11.6v2.2c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-2.2" />
          <g className="si si-drop text-volt">
            <ellipse cx="12" cy="7.4" rx="7" ry="2.5" />
            <path d="M5 7.4v2.2c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V7.4" />
          </g>
        </>
      )}
      {kind === "leader" && (
        <>
          <path d="M12 13v3.5M8.5 20h7l-1-3.5h-5Z" />
          <g className="si si-lift text-volt">
            <path d="M8 4h8v5a4 4 0 0 1-8 0Z" />
            <path d="M8 6H5.6A1.6 1.6 0 0 0 4 7.6 3.4 3.4 0 0 0 7.4 11H8M16 6h2.4A1.6 1.6 0 0 1 20 7.6 3.4 3.4 0 0 1 16.6 11H16" />
          </g>
        </>
      )}
      {kind === "starts" && (
        <>
          <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
          <path d="M8 3.5v4M16 3.5v4M4 10.5h16" />
          <text className="si si-flip fill-volt" x="12" y="18.3" textAnchor="middle" fontSize="7" fontWeight="600" stroke="none">
            {day}
          </text>
        </>
      )}
      {kind === "seals" && (
        <>
          <circle cx="12" cy="9.5" r="5.75" />
          <path d="M8.6 14.3 7.6 20.5l4.4-2 4.4 2-1-6.2" />
          <path className="si si-check text-volt" d="M9.6 9.6 11.3 11.3 14.6 8" pathLength={1} />
        </>
      )}
    </svg>
  );
}

function Stat({ i, kind, day, chars, value, label, source, children }: { i: number; kind: StatKind; day?: ReactNode; chars: number; value: ReactNode; label: string; source: ReactNode; children?: ReactNode }) {
  // The figure takes the room the icon leaves on its row and never more than 30% of the row per line of type, so a
  // long one ("6 Dec", "102.5") is set smaller and a short one is not set huge. `chars` is how many characters it has.
  const figure = `clamp(22px, min(30cqi, calc((100cqi - clamp(30px, 24cqi, 48px) - 0.5rem) / ${(chars * 0.56).toFixed(2)})), 76px)`;
  return (
    // Two across on a phone, four on a wide screen, every card the same size. The figure is sized from the card's own
    // width, so it stays in proportion to the card whatever the screen. Four across, the cards share their rows, so
    // figures, labels and pictures line up; two across, each card pins its last line to its foot instead.
    <li className="card flex flex-col p-4 sm:p-5 lg:row-span-4 lg:grid lg:grid-rows-subgrid lg:gap-y-0" style={rise(i * 0.12)}>
      {/* The rows inside the card are the containers, not the card: a card that is one could not share its rows. */}
      <div className="@container flex items-start justify-between gap-2">
        <span className="display num whitespace-nowrap" style={{ fontSize: figure }}>
          {value}
        </span>
        <StatIcon kind={kind} day={day} />
      </div>
      <span className="mt-1 text-[15px] font-semibold sm:text-[17px]">{label}</span>
      <div className="@container mt-4 flex min-w-0 items-center sm:mt-5">{children}</div>
      <p className="mt-auto pt-3 text-[13px] text-soft sm:pt-4 lg:mt-4 lg:pt-0">{source}</p>
    </li>
  );
}

function Players({ round, names, live }: { round: Round; names: string[]; live?: Round }) {
  const playing = live ? squads(live.id).length : 0;
  const shown = names.slice(0, 5);
  // An empty week is an opening, not a zero: the card asks for the first player instead of counting none.
  const first = !names.length;
  return (
    <Stat
      i={0}
      kind="players"
      chars={first ? 3 : String(names.length).length}
      value={first ? "1st" : <Tally n={names.length} />}
      label={first ? `Be first in week ${round.id}` : `${names.length === 1 ? "Player" : "Players"} in week ${round.id}`}
      source={playing ? `${playing} playing week ${live!.id} now` : "Free to enter"}
    >
      {names.length ? (
        <span className="flex" aria-hidden="true">
          {shown.map((n, i) => (
            <span key={i} className="sf-a sf-join -ml-2 flex size-7 items-center justify-center rounded-full bg-raised text-[12px] font-semibold ring-2 ring-pitch first:ml-0 sm:size-9 sm:text-[14px]" style={{ "--i": i } as CSSProperties}>
              {[...n][0]?.toUpperCase()}
            </span>
          ))}
          {names.length > shown.length && (
            <span className="sf-a sf-join -ml-2 flex h-7 items-center rounded-full bg-raised px-2 text-[12px] text-soft ring-2 ring-pitch sm:h-9 sm:px-2.5 sm:text-[14px]" style={{ "--i": shown.length } as CSSProperties}>
              +{names.length - shown.length}
            </span>
          )}
        </span>
      ) : null}
    </Stat>
  );
}

/** One coin from each list, dealt out from a stack. */
function InPlay({ lists }: { lists: RoundAsset[][] }) {
  const count = lists.reduce((n, l) => n + l.length, 0);
  return (
    <Stat i={1} kind="assets" chars={String(count).length} value={<Tally n={count} />} label={count ? `Assets in ${plural(lists.length, "list")}` : "Lists being prepared"} source={<Attribution />}>
      {count ? (
        // Five 36px coins are wider than a phone's card, so there they are drawn smaller.
        <span className="flex max-sm:origin-left max-sm:scale-[0.72]" aria-hidden="true">
          {lists.map(([a], i) => (
            <span key={a.slot} className="sf-a sf-fan -ml-2 rounded-full ring-2 ring-pitch first:ml-0" style={{ "--i": i, zIndex: lists.length - i } as CSSProperties}>
              <Coin src={a.image} name={a.name} size={36} />
            </span>
          ))}
        </span>
      ) : null}
    </Stat>
  );
}

/** The top of the latest week with scores, as bars against the leader; before any week has been played, when the first one starts. */
async function Leader({ latest, open }: { latest: Round; open: Round }) {
  const top = latest.id !== open.id ? (await table(latest)).list.filter((s) => s.total != null).slice(0, 3) : [];
  if (!top.length) {
    const t = open.starts_at;
    // Sized from the UTC date; the reader's own date differs by a day at most, and so by a character at most.
    const chars = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(t * 1000).length;
    return <Stat i={2} kind="starts" day={<LocalTime t={t} as="day" />} chars={chars} value={<LocalTime t={t} as="date" />} label={`Week ${open.id} starts`} source={<LocalTime t={t} as="deadline" />} />;
  }
  const [first] = top;
  const final = latest.status === "final";
  return (
    <Stat
      i={2}
      kind="leader"
      chars={first.total!.toFixed(1).length}
      value={
        <Flash value={first.total!}>{first.total!.toFixed(1)}</Flash>
      }
      label={`${first.nickname} ${final ? "won" : "leads"} week ${latest.id}`}
      source={final ? "Final" : "Live"}
    >
      <ol className="grid w-full max-w-64 grid-cols-[minmax(0,4.5rem)_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 text-[13px] leading-4">
        {top.map((s, i) => (
          <li key={s.id} className="col-span-3 grid grid-cols-subgrid items-center">
            <span className="truncate">{s.nickname}</span>
            <span
              aria-hidden="true"
              className={`sf-a sf-bar h-1.5 origin-left rounded-full ${i ? "bg-edge" : "bg-chalk"}`}
              style={{ "--i": i, transform: `scaleX(${first.total! > 0 ? Math.max(0, s.total! / first.total!) : 0})` } as CSSProperties}
            />
            <span className="num text-right">{s.total!.toFixed(1)}</span>
          </li>
        ))}
      </ol>
    </Stat>
  );
}

/** Every fingerprint sent to Solana: each week's entries at its deadline and its results once final. */
function Seals({ open }: { open: Round }) {
  const rounds = Array.from({ length: open.id }, (_, i) => getRound(i + 1)).filter((r): r is Round => Boolean(r));
  // Oldest first, so the last one is the latest.
  const txs = rounds.flatMap((r) => [r.seal_tx, r.results_tx]).filter((t): t is string => Boolean(t));
  const latest = txs.at(-1);
  const stamp = (
    <span className="sf-a sf-stamp">
      <SolanaMark size={22} />
    </span>
  );
  return (
    <Stat i={3} kind="seals" chars={String(txs.length).length} value={<Tally n={txs.length} />} label={txs.length === 1 ? "Seal on Solana" : "Seals on Solana"} source={latest ? "Each week's entries and results" : "First seal at Sunday's deadline"}>
      {latest ? (
        <a href={explorerUrl(latest)} target="_blank" rel="noopener noreferrer" className="-my-2 flex min-h-11 w-fit max-w-full items-center gap-2 text-[14px] text-chalk hover:text-volt">
          {stamp}
          <span className="sr-only">Latest seal: </span>
          {/* The hash types itself in: a cover the colour of the card steps off it one character at a time. */}
          {/* A phone's card has no room for the hash, so there the link is the Solana mark and the arrow. */}
          <span className="mono relative hidden min-w-0 truncate @[11rem]:block">
            {short(latest)}
            <span aria-hidden="true" className="sf-a sf-type absolute inset-0 bg-pitch" style={{ "--n": short(latest).length } as CSSProperties} />
          </span>
          <Icon name="external" size={16} className="text-soft" />
        </a>
      ) : (
        <span className="flex items-center gap-2 text-[14px]">
          {stamp}
          <Countdown until={open.starts_at} from={now()} className="mono" />
        </span>
      )}
    </Stat>
  );
}
