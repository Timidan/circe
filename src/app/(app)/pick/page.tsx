import { connection } from "next/server";
import { LiveRefresh } from "@/components/live";
import { Picker } from "@/components/picker";
import { Disclaimer } from "@/components/ui";
import { seasonWeeks } from "@/lib/config";
import { now } from "@/lib/db";
import { getLeague } from "@/lib/leagues";
import { chipsLeft, ensureRound, openRoundId, roundAssets, squadOf } from "@/lib/rounds";
import { CHIPS, SLOTS } from "@/lib/scoring";
import { currentPlayer, heldWallet } from "@/lib/session";
import { short } from "@/lib/time";
import { SLOT_INFO, ruleOf } from "@/lib/slots";
import { heldCoins } from "@/lib/wallet";

export default async function PickPage({ searchParams }: { searchParams: Promise<{ join?: string }> }) {
  await connection(); // the open round depends on the time of the request
  const player = await currentPlayer();
  const round = ensureRound(openRoundId());
  const assets = roundAssets(round.id);
  const mine = player ? squadOf(round.id, player.id) : undefined;
  // A wallet a newcomer connected before picking: saving the squad links it.
  const held = player ? null : await heldWallet();
  // A linked wallet's own holdings, so the picker can say which of these the player already owns. Never stored.
  const owned = player?.wallet ? await heldCoins(player.wallet) : null;
  const joining = (await searchParams).join;
  const league = joining ? getLeague(joining) : undefined;
  const lists = SLOTS.map((slot) => ({
    slot,
    title: SLOT_INFO[slot].title,
    rule: ruleOf(slot, assets),
    assets: assets.filter((a) => a.slot === slot).map((a) => ({
      key: a.key, name: a.name, symbol: a.symbol, image: a.image, change7d: a.change_7d,
      price: a.price_now ?? a.price_listed, spark: a.spark ? (JSON.parse(a.spark) as number[]) : null,
      // A new token's pool age, liquidity and holder facts: what a newcomer needs to judge it.
      note: slot === "new" ? a.note : null,
      held: a.kind === "coin" && !!owned?.has(a.key),
    })),
  }));

  return (
    // pb-40 on a phone: room under the last line for the five and the next-step button pinned above the tab bar.
    <main className="pt-2 pb-40 lg:pt-0 lg:pb-0">
      <LiveRefresh seconds={60} />
      <h1 className="sr-only">Pick your five for week {round.id}</h1>
      {league && (
        <p className="mb-1 text-[15px] text-soft lg:mb-4">
          Joining <span className="font-semibold text-volt">{league.name}</span>
        </p>
      )}
      {assets.length ? (
        <Picker
          // A new week starts the picker afresh: picks from the week that closed do not carry into it.
          key={round.id}
          round={round.id}
          seasonWeeks={seasonWeeks(round.id)}
          lists={lists}
          initial={{ picks: mine?.picks ?? {}, captain: mine?.captain ?? null, vice: mine?.vice ?? null, chip: mine?.chip ?? null, guess: mine?.guess ?? null }}
          chipsLeft={player ? chipsLeft(player.id, round.id) : (Object.fromEntries(CHIPS.map((c) => [c, 1])) as Record<(typeof CHIPS)[number], number>)}
          tieBreak={assets.find((a) => a.slot === "blue")?.name ?? null}
          needsNickname={!player}
          wallet={held ? short(held, 4, 4) : null}
          join={league?.code ?? null}
          until={round.starts_at}
          from={now()}
        />
      ) : (
        <p className="mt-8 text-[17px]">Lists not ready yet. Check back soon.</p>
      )}
      <p className="mt-6 text-[13px] text-soft lg:mt-12">Hidden until the deadline. <Disclaimer /></p>
    </main>
  );
}
