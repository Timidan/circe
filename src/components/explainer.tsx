"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { LocalTime } from "@/components/local-time";
import { Coin, MovePill } from "@/components/ui";
import { FULL_RANGE_FROM, MIN_LIST, pointsRange } from "@/lib/scoring";

// How the game works, in four small scenes. The scenes are decoration, hidden from screen readers: the titles and
// lines carry the meaning. Their keyframes are in globals.css under "How it works".

const [TOP, LAST] = pointsRange(FULL_RANGE_FROM);
const STEP = (TOP - LAST) / (FULL_RANGE_FROM - 1);
const [TOP5, LAST5] = pointsRange(5);

const RULES = [
  "Lists: blue-chip, Solana token, new token, stock, gold or fund.",
  `A list under ${MIN_LIST} assets sits out that week.`,
  "Ranked by price move from one deadline to the next.",
  `A list of ${FULL_RANGE_FROM}+ scores ${TOP} down to ${LAST}.`,
  `A list of 5 scores ${TOP5} down to ${LAST5}.`,
  "Captain scores ×2; if it has no price, the backup captain does.",
];

const css = (vars: Record<string, string | number>) => vars as CSSProperties;

/** A coin the scenes show: one from each of this week's lists, or initials when there are none. */
export type SceneCoin = { name: string; image: string | null; solana?: boolean };
const INITIALS: SceneCoin[] = ["BTC", "JUP", "ZEUS", "NVDA", "PAXG"].map((name) => ({ name, image: null }));

/** Five empty slots; a coin is lobbed into each in turn. */
function Pick({ coins }: { coins: SceneCoin[] }) {
  const five = INITIALS.map((initials, i) => coins[i] ?? initials);
  return (
    <div className="flex h-full items-center justify-center pt-4">
      {/* Drawn larger once the steps sit four across, so the logos read at a glance. */}
      <div className="flex w-full max-w-[140px] justify-between @4xl:scale-125">
        {five.map((coin, i) => (
          <span key={i} className="relative size-[22px] rounded-full border border-dashed border-edge" style={css({ "--i": i })}>
            <span className="ex-a ex-pick-x absolute -inset-px">
              <span className="ex-a ex-pick-y block">
                <span className="ex-a ex-pick-land block">
                  <Coin src={coin.image} name={coin.name} size={22} solana={coin.solana} />
                </span>
              </span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** A number rolling over: the old value winds down, then leaves upward as the new one comes up from below. */
function Roll({ from, to, className }: { from: string; to: string; className: string }) {
  return (
    <span className={`num relative block overflow-hidden ${className}`}>
      <span className="ex-a ex-now block">{to}</span>
      <span className="ex-a ex-was absolute inset-0 block">{from}</span>
    </span>
  );
}

/** The armband goes on, and first place's points double. */
function Captain({ coins }: { coins: SceneCoin[] }) {
  const coin = coins[0] ?? { name: "SOL", image: null };
  return (
    <div className="flex h-full items-center justify-center gap-3">
      <span className="ex-a ex-cap relative block">
        <Coin src={coin.image} name={coin.name} size={44} solana={coin.solana} />
        <span className="ex-a ex-ring absolute inset-0 block rounded-full ring-2 ring-volt" />
      </span>
      <span className="flex items-start gap-1">
        <Roll from={String(TOP)} to={String(2 * TOP)} className="h-9 text-[30px] leading-9 tracking-[-0.04em]" />
        <span className="ex-a ex-x2 block text-[14px] font-semibold text-volt">×2</span>
      </span>
    </div>
  );
}

// One list, best first. `from` is how many rows away each starts: the riser climbs past two falls, and the smaller
// fall ends above the bigger one. The last row fades out under the edge, because the list goes on.
const WEEK = [
  { move: 6.2, from: 2 },
  { move: -1.4, from: -1 },
  { move: -4.8, from: -1 },
  { move: -6.1, from: 0 },
];

function Week() {
  return (
    <div className="flex h-full flex-col items-center gap-1 leading-[14px] [mask-image:linear-gradient(#000_75%,transparent)]" style={css({ "--beat": "0.18s" })}>
      {WEEK.map((row, i) => (
        <div
          key={row.move}
          className={`ex-a ex-sort flex h-[26px] items-center gap-2.5 ${row.from > 0 ? "relative z-10" : ""}`}
          style={css({ "--from": row.from, "--lag": row.from > 0 ? "0s" : "0.08s" })}
        >
          <MovePill value={row.move} />
          <span className="ex-a ex-score num block w-5 text-right text-[15px] font-semibold" style={css({ "--i": i })}>
            {TOP - i * STEP}
          </span>
        </div>
      ))}
    </div>
  );
}

const LEAGUE = [
  { name: "You", total: "66.5", was: "54.5", from: 2 },
  { name: "Kemi", total: "61.5", from: -1 },
  { name: "Tolu", total: "58.0", from: -1 },
];

/** Your week's points come in, and your row climbs the table past your friends. */
function League() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex w-full max-w-[150px] gap-1.5 text-[14px] leading-[26px]">
        <div className="num flex flex-col gap-1 text-[13px] text-soft">
          {LEAGUE.map((r, i) => (
            <span key={r.name}>{i + 1}</span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {LEAGUE.map((r) => (
            <div
              key={r.name}
              className={`ex-a ex-sort flex justify-between gap-2 rounded-[8px] px-2 ${r.was ? "relative z-10 bg-raised" : ""}`}
              style={css({ "--from": r.from, "--lag": r.was ? "0s" : "0.08s" })}
            >
              <span className={r.was ? "font-semibold text-volt" : ""}>{r.name}</span>
              {r.was ? <Roll from={r.was} to={r.total} className="h-[26px]" /> : <span className="num">{r.total}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const STEPS: { title: string; line: string; Scene: (props: { coins: SceneCoin[] }) => ReactNode }[] = [
  { title: "Pick your five", line: "One from each of five lists.", Scene: Pick },
  { title: "Name a captain", line: "Your captain's points count double.", Scene: Captain },
  { title: "Watch the week", line: "Picks rank in their list by price move.", Scene: Week },
  { title: "Climb your league", line: "Each week moves your league table.", Scene: League },
];

export function Explainer({ coins, deadline }: { coins?: SceneCoin[]; deadline: number }) {
  // The page refreshes every minute and draws new coins each time; the scenes keep the ones they started with.
  const [shown] = useState(coins ?? []);
  const steps = useRef<HTMLOListElement>(null);
  // The scenes run only while on screen, and the button holds them still (moving content needs a way to stop it).
  const [onScreen, setOnScreen] = useState(true);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.2 });
    io.observe(steps.current!);
    return () => io.disconnect();
  }, []);

  return (
    <div className="@container">
      {/* By the room the steps have, not the screen: on a phone each step is one row, picture beside words, all the
          same height; with more room they stand two across, then four, picture above words. */}
      <ol ref={steps} data-paused={held || !onScreen ? "" : undefined} className="ex grid auto-rows-fr grid-cols-1 gap-2 @[30rem]:grid-cols-2 @4xl:grid-cols-4">
        {STEPS.map(({ title, line, Scene }, i) => (
          <li key={title} className="flex items-center gap-4 rounded-[18px] bg-pitch p-3 @[30rem]:block" style={css({ "--d": `${i * 1.2}s` })}>
            <div aria-hidden="true" className="h-[116px] w-[42%] max-w-[150px] shrink-0 @[30rem]:w-auto @[30rem]:max-w-none">
              <Scene coins={shown} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="flex gap-2 text-[16px] leading-snug font-semibold @[30rem]:mt-3">
                <span className="num text-soft">{i + 1}</span>
                {title}
              </h3>
              <p className="mt-1 text-[14px] leading-snug text-soft">{line}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-2 flex items-start justify-between gap-3">
        {/* Each fact stays on one line; a line may break only after a dot. */}
        <p className="pt-3 text-[14px] text-soft">
          {["Free", "No money in or out", <>Picks close <LocalTime t={deadline} as="deadline" /></>, "Sealed on Solana"].map((fact, i) => (
            <Fragment key={i}>
              {i > 0 && " · "}
              <span className="whitespace-nowrap">{fact}</span>
            </Fragment>
          ))}
        </p>
        <button
          type="button"
          aria-pressed={held}
          aria-label="Pause the animation"
          onClick={() => setHeld(!held)}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-soft hover:text-chalk motion-reduce:hidden"
        >
          <Icon name={held ? "play" : "pause"} size={18} />
        </button>
      </div>

      <details className="group">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          Full rules
          <Icon name="down" size={18} className="text-soft transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <ul className="mb-2 list-disc space-y-1 pl-5 text-[15px] leading-snug text-soft marker:text-edge">
          {RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/**
 * A list whose items play their entrance (`.sf-a` pieces and counts) once each item is half on screen, so "The game so
 * far" moves where it can be seen. Until then they hold their first frame; with motion off they show their last.
 */
export function PlayInView({ children, className = "" }: { children: ReactNode; className?: string }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-in", "");
          io.unobserve(e.target);
        }
      },
      { threshold: 0.5 },
    );
    list.current!.querySelectorAll(":scope > li").forEach((li) => io.observe(li));
    return () => io.disconnect();
  }, []);
  return (
    <ul ref={list} className={`sf ${className}`}>
      {children}
    </ul>
  );
}
