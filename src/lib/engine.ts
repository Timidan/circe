import { LIST_REFRESH_SECONDS } from "./config.ts";
import { now, snapshot } from "./db.ts";
import { drawFixtures, scoreLeagues } from "./leagues.ts";
import { remind } from "./push.ts";
import { ensureRound, hasSquads, lockRound, openRoundId, roundAssets, saveLists, savePrices, settleRound, unfinished } from "./rounds.ts";
import { SLOTS } from "./scoring.ts";
import { sealRound, unsealed } from "./seal.ts";
import { awardTrophies } from "./trophies.ts";
import { buildLists, prices, type Asset } from "./slots.ts";

// The one job that moves the game forward. A scheduler calls it every few minutes; it is safe to call at any time.

/** Where lists and prices come from. Coingecko in production; a fixed table in tests and rehearsals. */
export type Source = {
  /** `fresh` skips any cache. */
  lists(fresh: boolean): Promise<Asset[]>;
  prices(assets: { key: string; kind: string; ref: string }[]): Promise<Record<string, number>>;
};
const coingecko: Source = { lists: buildLists, prices: (assets) => prices(assets, 0) };

/** How long an empty list waits before it is asked for again. */
const RETRY_SECONDS = 15 * 60;

let running: Promise<unknown> = Promise.resolve();

/** Runs one step at a time, however many callers ask at once. Returns what changed, in plain words. */
export function tick(opts: { rebuild?: boolean; source?: Source } = {}): Promise<string[]> {
  const run = () => step(opts.rebuild ?? false, opts.source ?? coingecko);
  const next = running.then(run, run);
  running = next.catch(() => undefined);
  return next;
}

async function step(rebuild: boolean, source: Source): Promise<string[]> {
  const done: string[] = [];
  const open = ensureRound(openRoundId());

  const emptySlots = () => SLOTS.filter((slot) => !roundAssets(open.id).some((a) => a.slot === slot));
  const stale = !open.lists_built_at || now() - open.lists_built_at > LIST_REFRESH_SECONDS;
  // A list that came back empty is asked for again, fresh, every 15 minutes until someone enters; after that the lists are frozen.
  // Only the empty lists are filled, so the others do not change under a player who is picking.
  const retry = !stale && !rebuild && !hasSquads(open.id) && emptySlots().length > 0 && now() - open.lists_built_at! > RETRY_SECONDS;
  if (stale || rebuild || retry) {
    // Building next week's lists takes a dozen calls. If one fails, this week's deadline and result must still happen.
    try {
      const lists = await source.lists(rebuild || retry);
      // An empty answer would wipe every list. Keep what we have and say so.
      if (!lists.length) throw new Error("the source returned nothing");
      const frozen = hasSquads(open.id);
      saveLists(open.id, lists, { fill: retry });
      const empty = emptySlots();
      const what = frozen ? "lists for round " + open.id + " are frozen, notes refreshed" : (retry ? "filled empty lists for round " : "built lists for round ") + open.id;
      done.push(`${what} (${roundAssets(open.id).length} assets)` + (empty.length ? `; EMPTY, ${frozen ? "skipped this week" : "will be asked for again"}: ${empty.join(", ")}` : ""));
    } catch (e) {
      done.push(`lists for round ${open.id} NOT built: ${why(e)}`);
    }
  }

  // Prices first, so a lock or a settle in this same step uses prices that are seconds old.
  // A round whose prices could not be fetched waits for the next step: a late lock is fair to everyone, a stale price is not.
  const priced = new Set<number>();
  for (const round of unfinished()) {
    const assets = roundAssets(round.id);
    try {
      if (assets.length) {
        const got = await source.prices(assets);
        savePrices(round.id, got);
        // A 200 with half the prices missing is an outage, not a market: an asset with no price at the lock is void.
        const short = ["coin", "rwa"].filter((kind) => {
          const of = assets.filter((a) => a.kind === kind);
          return of.filter((a) => got[a.key] != null).length * 2 < of.length;
        });
        if (short.length) throw new Error(`fewer than half the ${short.join(" and ")} prices came back`);
      }
      priced.add(round.id);
    } catch (e) {
      done.push(`prices for round ${round.id} NOT refreshed: ${why(e)}`);
    }
  }

  // A copy of the database once a day, and just before a deadline or a result changes it for good.
  const day = new Date(now() * 1000).toISOString().slice(0, 10);
  const copy = (name: string) => {
    try {
      if (snapshot(name)) done.push(`saved a copy of the database: ${name}`);
    } catch (e) {
      done.push(`copy of the database NOT saved: ${why(e)}`);
    }
  };
  copy(`day-${day}`);

  for (const round of unfinished()) {
    if (round.status !== "open" || round.starts_at > now() || !priced.has(round.id)) continue;
    copy(`before-lock-round-${round.id}`);
    const locked = lockRound(round.id, () => drawFixtures(round.id));
    if (locked) done.push(`locked round ${round.id}: ${locked.squads} squads, ${locked.carried} carried over`);
  }

  for (const round of unfinished()) {
    if (round.status !== "live" || round.ends_at > now() || !priced.has(round.id)) continue;
    copy(`before-settle-round-${round.id}`);
    const settled = settleRound(round.id, (points) => {
      scoreLeagues(round.id, points);
      awardTrophies(round.id);
    });
    if (settled) done.push(`settled round ${round.id}`);
  }

  // The seal is published after the lock and never blocks it: a failed send is retried on the next step.
  for (const round of unsealed()) {
    try {
      const sealed = await sealRound(round);
      if (sealed.length) done.push(`sealed round ${round.id} ${sealed.join(" and ")} on Solana`);
    } catch (e) {
      done.push(`seal for round ${round.id} failed: ${why(e)}`);
    }
  }

  // Reminders go last, so a slow push service never holds up a lock, a result or a seal.
  try {
    done.push(...(await remind()));
  } catch (e) {
    done.push(`reminders failed: ${why(e)}`);
  }
  return done;
}

const why = (e: unknown) => (e instanceof Error ? e.message : "unknown error");
