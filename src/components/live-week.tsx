import Link from "next/link";
import type { CSSProperties } from "react";
import { Flash } from "@/components/flash";
import { Race } from "@/components/race";
import { WeekState } from "@/components/result";
import { Attribution, Coin, button } from "@/components/ui";
import { roundAssets, table, type Round } from "@/lib/rounds";
import { SLOTS } from "@/lib/scoring";
import { raceOf } from "@/lib/views";

/**
 * The week in play, for someone who is not in it: the race so far, the top of the table with each squad's five, and
 * the way to the rest. The landing page's first screen and a visitor's dashboard both show it.
 */
export async function LiveWeek({ round, className = "", delay = 0.24 }: { round: Round; className?: string; delay?: number }) {
  const { list, points } = await table(round);
  if (!list.length || !points) return null;
  const assets = roundAssets(round.id);
  const field = raceOf(round, list);
  return (
    <section aria-labelledby="live-week" className={`rise card w-full p-5 ${className}`} style={{ "--d": `${delay}s` } as CSSProperties}>
      <h2 id="live-week" className="sr-only">
        Week {round.id}, being played now
      </h2>
      <WeekState round={round} />
      <Race round={round} x={field.x} runners={field.runners} className="@container mt-4" />
      <ol className="mt-3">
        {list.slice(0, 3).map((s, i) => (
          <li key={s.id}>
            {/* Their whole week, pick by pick. */}
            <Link href={`/s/${s.id}`} className="lift -mx-5 grid min-h-14 grid-cols-[1.25rem_minmax(0,1fr)_auto_3.25rem] items-center gap-3 border-t border-line px-5">
              <span className="num text-[14px] text-soft">{i + 1}</span>
              <span className="truncate text-[16px] font-semibold">{s.nickname}</span>
              <span className="flex -space-x-1.5" aria-hidden="true">
                {SLOTS.filter((slot) => s.picks[slot]).map((slot) => {
                  const a = assets.find((x) => x.slot === slot && x.key === s.picks[slot]);
                  return <Coin key={slot} src={a?.image} name={a?.name ?? slot} size={24} ring={s.captain === slot ? "captain" : undefined} />;
                })}
              </span>
              <span className="num text-right text-[17px] font-semibold">{s.total != null && <Flash value={s.total}>{s.total.toFixed(1)}</Flash>}</span>
            </Link>
          </li>
        ))}
      </ol>
      {/* On the landing page this card is the colour of a secondary button, so its button is drawn a step lighter than any card. */}
      <Link href={`/week/${round.id}`} className={`mt-4 w-full ${button.secondary} bg-chalk/10! hover:bg-chalk/15!`}>
        Week {round.id} standings
      </Link>
      <p className="mt-3 text-[13px] text-soft">
        <Attribution />
      </p>
    </section>
  );
}
