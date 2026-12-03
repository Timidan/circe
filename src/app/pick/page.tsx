import { connection } from "next/server";
import { Picker } from "@/components/picker";
import { ATTRIBUTION } from "@/lib/coingecko";
import { getLeague } from "@/lib/leagues";
import { chipsLeft, ensureRound, openRoundId, roundAssets, squadOf } from "@/lib/rounds";
import { CHIPS, SLOTS } from "@/lib/scoring";
import { currentPlayer } from "@/lib/session";
import { SLOT_INFO, ruleOf } from "@/lib/slots";
import { timeLeft } from "@/lib/time";

export default async function PickPage({ searchParams }: { searchParams: Promise<{ join?: string }> }) {
  await connection(); // the open round depends on the time of the request
  const player = await currentPlayer();
  const round = ensureRound(openRoundId());
  const assets = roundAssets(round.id);
  const mine = player ? squadOf(round.id, player.id) : undefined;
  const joining = (await searchParams).join;
  const league = joining ? getLeague(joining) : undefined;
  const lists = SLOTS.map((slot) => ({
    slot,
    title: SLOT_INFO[slot].title,
    rule: ruleOf(slot, assets),
    assets: assets.filter((a) => a.slot === slot).map((a) => ({
      key: a.key, name: a.name, symbol: a.symbol, image: a.image, change7d: a.change_7d,
      price: a.price_now ?? a.price_listed, spark: a.spark ? (JSON.parse(a.spark) as number[]) : null,
    })),
  }));

  return (
    <main className="mx-auto max-w-md pt-2">
      <h1 className="sr-only">Pick your five for week {round.id}</h1>
      {league && (
        <p className="mb-1 text-[15px] text-soft">
          Joining <span className="font-semibold text-volt">{league.name}</span>
        </p>
      )}
      {assets.length ? (
        <Picker
          lists={lists}
          initial={{ picks: mine?.picks ?? {}, captain: mine?.captain ?? null, vice: mine?.vice ?? null, chip: mine?.chip ?? null, guess: mine?.guess ?? null }}
          chipsLeft={player ? chipsLeft(player.id, round.id) : (Object.fromEntries(CHIPS.map((c) => [c, 1])) as Record<(typeof CHIPS)[number], number>)}
          tieBreak={assets.find((a) => a.slot === "blue")?.name ?? null}
          needsNickname={!player}
          join={league?.code ?? null}
          closes={timeLeft(round.starts_at)}
        />
      ) : (
        <p className="mt-8 text-[17px]">This week&apos;s lists are being prepared. Check back in a few minutes.</p>
      )}
      <p className="mt-6 text-[13px] text-soft">Other players see your five only after the deadline. A game, not advice. {ATTRIBUTION}.</p>
    </main>
  );
}
