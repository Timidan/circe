"use client";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";
import { save } from "@/app/actions";
import { Countdown } from "@/components/countdown";
import { Coin, MovePill, Panel, Spark, button, title } from "@/components/ui";
import { Icon } from "@/components/icons";
import { CHIP_NAME, pointsRange, type Chip, type Slot } from "@/lib/scoring";
import { usd } from "@/lib/time";

export type SlotList = {
  slot: Slot;
  title: string;
  rule: string;
  assets: { key: string; name: string; symbol: string; image: string | null; change7d: number | null; price: number | null; spark: number[] | null; note: string | null; held: boolean }[];
};

type Props = {
  /** The week these lists belong to. Sent with the save, so a page left open past the deadline cannot enter the next week. */
  round: number;
  lists: SlotList[];
  initial: { picks: Partial<Record<Slot, string>>; captain: Slot | null; vice: Slot | null; chip: Chip | null; guess: number | null };
  chipsLeft: Record<Chip, number>;
  /** The weeks each boost lasts for, "weeks 1–4". */
  seasonWeeks: string;
  /** The coin whose weekly change settles level scores. */
  tieBreak: string | null;
  needsNickname: boolean;
  /** A wallet this newcomer connected before picking, shortened: it is linked when the squad is saved. */
  wallet: string | null;
  join: string | null;
  /** The deadline, and the server's time when the page was made, both in unix seconds. */
  until: number;
  from: number;
};

const SHORT: Record<Slot, string> = { blue: "Blue chip", sol: "Solana", new: "New", stock: "Stock", gold: "Gold or fund" };
const CHIP_TEXT: Record<Chip, [string, string]> = {
  triple: [CHIP_NAME.triple, "Your captain scores triple, not double"],
  shield: [CHIP_NAME.shield, "Your worst pick scores at least 5.5"],
};
const field = "h-12 w-full rounded-[12px] border border-edge bg-night px-3 text-[16px] text-chalk placeholder:text-soft/60 focus:border-volt";
// The list's columns on a wide screen: choice, asset, price, 7-day chart, move. Header and rows share them; one
// heading covers the chart and the move, both the last 7 days.
const COLS = "lg:grid lg:grid-cols-[24px_minmax(0,2fr)_minmax(92px,1fr)_minmax(120px,1fr)_80px] lg:gap-3 xl:gap-6";
// The five on a phone: one grey track above the tab bar with a place for each list, and a lighter block on the list you
// are choosing from. A place shows its pick's logo once it has one, so the squad fills in as you go.
const DOCK: Record<Slot, string> = { blue: "Blue chip", sol: "Solana", new: "New", stock: "Stock", gold: "Gold" };
// Tailwind's lg. The wide chart is drawn by size, not hidden by CSS: a chart's fill breaks inside a hidden copy.
const WIDE = "(min-width: 64rem)";
const onWide = (change: () => void) => {
  const m = matchMedia(WIDE);
  m.addEventListener("change", change);
  return () => m.removeEventListener("change", change);
};

/**
 * Picking as a market app would do it: one step on screen at a time. A step for each list, then captain and
 * vice-captain, then the chip and save. On a phone the chips along the top say where you are and the white button
 * at the bottom is always the next step; on a wide screen a rail beside the step holds your five, the clock and the
 * button.
 */
export function Picker({ round, lists, initial, chipsLeft, seasonWeeks, tieBreak, needsNickname, wallet, join, until, from }: Props) {
  const inPlay = lists.filter((l) => l.assets.length);
  const ROLES = inPlay.length;
  const FINISH = inPlay.length + 1;
  const [picks, setPicks] = useState(initial.picks);
  const [captain, setCaptain] = useState(initial.captain);
  const [vice, setVice] = useState(initial.vice);
  const [chip, setChip] = useState<Chip | "">(initial.chip ?? "");
  const firstGap = (p: Partial<Record<Slot, string>>) => inPlay.findIndex((l) => !p[l.slot]);
  const [step, setStep] = useState(() => {
    const gap = firstGap(initial.picks);
    return gap >= 0 ? gap : initial.captain ? FINISH : ROLES;
  });
  const [hint, setHint] = useState("");
  // Typed values live here, not in the inputs, so going back to change a pick does not wipe them.
  const [nickname, setNickname] = useState("");
  const [guess, setGuess] = useState(initial.guess == null ? "" : String(initial.guess));
  const [extras, setExtras] = useState(!!initial.chip || initial.guess != null);
  const [state, action, pending] = useActionState(save, { error: "" });
  const list = inPlay[step];
  const pick = (l: SlotList) => l.assets.find((x) => x.key === picks[l.slot]);
  const roleOf = (s: Slot) => (captain === s ? "captain" : vice === s ? "vice" : undefined);
  const wide = useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false);
  const captainPick = inPlay.find((l) => l.slot === captain);
  const captainCoin = captainPick && pick(captainPick);

  // All five picked and a captain named: only the review is left.
  const complete = firstGap(picks) < 0 && !!captain;

  function go(to: number) {
    setHint("");
    setStep(to);
    window.scrollTo({ top: 0 });
  }
  function choose(slot: Slot, key: string) {
    const next = { ...picks, [slot]: key };
    setPicks(next);
    // On to the next list still empty, or to the captain once all five are in.
    const gap = firstGap(next);
    go(gap >= 0 ? gap : captain ? FINISH : ROLES);
  }
  function makeCaptain(slot: Slot) {
    if (vice === slot) setVice(captain);
    setCaptain(slot);
  }
  function next() {
    if (list && !picks[list.slot]) return setHint(`Pick one ${SHORT[list.slot].toLowerCase()} to go on.`);
    if (step === ROLES && !captain) return setHint("Choose a captain to go on.");
    const gap = firstGap(picks);
    // Everything chosen already: this was a look back at one list, so return to the review.
    if (list && complete) return go(FINISH);
    go(step < ROLES - 1 ? step + 1 : gap >= 0 && step < ROLES ? gap : step + 1);
  }
  // The save button stays enabled; pressing it early says what is missing and goes to the first gap.
  function check(e: React.FormEvent<HTMLFormElement>) {
    const gap = firstGap(picks);
    if (gap >= 0 || !captain) {
      e.preventDefault();
      go(gap >= 0 ? gap : ROLES);
      setHint(gap >= 0 ? `Pick your ${inPlay[gap].title.toLowerCase()} first.` : "Choose a captain first.");
    }
  }

  const nextLabel =
    list && complete ? "Back to review" : step < ROLES - 1 ? `Next: ${SHORT[inPlay[step + 1].slot]}` : step === ROLES - 1 ? "Next: captain" : step === ROLES ? "Next: review" : null;
  // The button only offers a step you can take: a list needs its pick first (tapping one moves on by itself), the
  // captain step needs a captain. Until then the screen says what to pick, and no button contradicts it.
  const ready = list ? !!picks[list.slot] : step === ROLES ? !!captain : true;
  const [best, worst] = list ? pointsRange(list.assets.length) : [0, 0];

  return (
    <form action={action} onSubmit={check} className="lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail)] lg:items-start lg:gap-10">
      <div>
        <div className="flex min-h-12 items-center justify-between lg:hidden">
          {step > 0 ? (
            <button type="button" onClick={() => go(step - 1)} aria-label="Back" className="-ml-2 flex size-11 items-center justify-center rounded-full active:bg-raised">
              <Icon name="left" size={24} />
            </button>
          ) : (
            <Link href="/app" aria-label="Back to this week" className="-ml-2 flex size-11 items-center justify-center rounded-full active:bg-raised">
              <Icon name="left" size={24} />
            </Link>
          )}
          <p className="text-[15px] text-soft">
            Closes in <Countdown until={until} from={from} />
          </p>
        </div>

        {list && (
          <section key={list.slot} className="rise mt-5 lg:mt-0">
            <h2 className={title}>{list.title}</h2>
            {/* What a pick is a call on, before the charts of the week just gone can suggest otherwise. */}
            <p className="mt-1 text-[17px] font-semibold">Which will rise most next week?</p>
            <p className="text-[15px] text-soft">
              <span className="text-chalk">
                Pick {step + 1} of {inPlay.length}
              </span>{" "}
              · 1st scores {best} · last {worst}
            </p>
            <details className="mt-1 max-w-xl text-[14px] text-soft">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-volt">How this list is made</summary>
              <p className="pb-2">{list.rule}</p>
            </details>
            {/* Header and rows hang 16px out on both sides, so their radios line up with the title's left edge. */}
            <div className={`-mx-4 mt-2 flex justify-end px-4 pb-2 text-[13px] text-soft ${COLS}`}>
              <span className="hidden lg:col-start-2 lg:block">Asset</span>
              <span className="hidden text-right lg:block">Price</span>
              <span className="lg:col-span-2 lg:text-right">Last 7 days</span>
            </div>
            <div role="radiogroup" aria-label={list.title} onKeyDown={roving} className="-mx-4">
              {list.assets.map((a, i) => {
                const on = picks[list.slot] === a.key;
                return (
                  <button
                    key={a.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on || (!picks[list.slot] && i === 0) ? 0 : -1}
                    title={a.name}
                    onClick={() => choose(list.slot, a.key)}
                    className={`flex min-h-[68px] w-full flex-wrap items-center gap-3 border-t border-line px-4 text-left transition-colors ${COLS} ${on ? "bg-volt/10" : "hover:bg-pitch active:bg-raised"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color] duration-200 ${on ? "border-volt bg-volt text-ink" : "border-edge"}`}
                    >
                      {on && <Icon name="check" size={14} className="tick" />}
                    </span>
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <Coin src={a.image} name={a.name} size={36} solana={list.slot === "sol" || list.slot === "new"} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="mono truncate text-[16px] font-semibold">${a.symbol}</span>
                          {a.held && (
                            <span title="In your wallet" className="flex shrink-0 text-volt">
                              <Icon name="wallet" size={16} />
                              <span className="sr-only">, in your wallet</span>
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[13px] text-soft">{a.name}</span>
                      </span>
                    </span>
                    <span className="mono hidden text-right text-[15px] lg:block">{usd(a.price)}</span>
                    <Spark values={a.spark} width={wide ? 120 : 52} height={wide ? 32 : 24} className="max-[359px]:hidden" />
                    <MovePill value={a.change7d} className="lg:justify-self-end" />
                    {/* Its own line under the row, lined up with the symbol: the name column is too narrow on a phone. */}
                    {a.note && (
                      <span className="-mt-2 basis-full pb-3 pl-[84px] text-[13px] leading-snug text-soft lg:col-span-4 lg:col-start-2 lg:mt-[-10px] lg:pl-12">{a.note}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === ROLES && (
          <section className="rise mt-5 lg:mt-0">
            <h2 className={title}>Captain</h2>
            <p className="mt-1 text-[15px] text-soft">{chip === "triple" ? "Your captain scores ×3 this week." : "Your captain scores double."}</p>
            <Roles title="Captain" lists={inPlay} all={inPlay} picks={picks} selected={captain} onPick={makeCaptain} tone="captain" />
            {captain && (
              <>
                <h3 className="mt-8 text-[22px] font-semibold lg:mt-10">Backup captain</h3>
                <p className="mt-1 text-[15px] text-soft">Optional. Scores double instead if your captain has no price.</p>
                <Roles
                  title="Backup captain"
                  lists={inPlay.filter((l) => l.slot !== captain)}
                  all={inPlay}
                  picks={picks}
                  selected={vice}
                  onPick={(s) => setVice(vice === s ? null : s)}
                  tone="vice"
                />
              </>
            )}
          </section>
        )}

        {step === FINISH && (
          <section className="rise mt-5 lg:mt-0">
            <h2 className={title}>Review</h2>
            {/* On a wide screen the rail already shows the five beside the save button. */}
            <div className="lg:hidden">
              <ul className="mt-4 flex justify-between">
                {inPlay.map((l) => {
                  const a = pick(l);
                  const role = roleOf(l.slot);
                  return (
                    <li key={l.slot} className="flex w-[19%] flex-col items-center gap-1.5">
                      <span className="relative flex">
                        <Coin src={a?.image} name={a?.name ?? l.slot} size={48} ring={role} solana={l.slot === "sol" || l.slot === "new"} />
                        {role === "captain" && (
                          // Top right: the bottom right corner carries the Solana badge on Solana picks.
                          <span className="absolute -top-1 -right-1 rounded-md bg-volt px-1 text-[12px] font-black text-ink">{chip === "triple" ? "×3" : "×2"}</span>
                        )}
                      </span>
                      <span className="mono w-full truncate text-center text-[12px] font-semibold">${a?.symbol}</span>
                      {/* The role in words under the coin, as on the app's home page. */}
                      <span className={`text-[12px] ${role === "captain" ? "font-semibold text-volt" : "text-soft"}`}>{role === "captain" ? "Captain" : role === "vice" ? "Backup" : " "}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* The one thing a new player must give comes first, in sight of the save button. */}
            {needsNickname && (
              <label className="mt-8 block lg:mt-6 lg:max-w-xl">
                <span className="block text-[22px] font-semibold">Your nickname</span>
                <span className="mt-1 block text-[15px] text-soft">
                  {wallet ? (
                    <>
                      Shown in tables. Your wallet <span className="mono text-chalk">{wallet}</span> becomes your login.
                    </>
                  ) : (
                    "Shown in tables. No account needed."
                  )}
                </span>
                <input name="nickname" required minLength={2} maxLength={20} autoComplete="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} className={`mt-3 ${field}`} />
              </label>
            )}

            {/* Optional choices fold away, with what is chosen still in view. */}
            <details open={extras} onToggle={(e) => setExtras(e.currentTarget.open)} className="group mt-8 border-y border-line lg:max-w-[38rem]">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span className="text-[16px] font-semibold">Boost and tie-break</span>
                <span className="flex items-center gap-2 text-[14px] text-soft">
                  {chip ? CHIP_TEXT[chip][0] : "No boost"}
                  {guess ? ` · ${guess}%` : ""}
                  <Icon name="down" size={18} className="transition-transform duration-200 group-open:rotate-180" />
                </span>
              </summary>
            <p className="text-[15px] text-soft">Optional. Each boost once in {seasonWeeks}. The top score in one of your leagues in a week wins Captain ×3 back for a later week.</p>
            <div role="radiogroup" aria-label="Boost" onKeyDown={roving} className="-mx-4 mt-2 lg:mx-0">
              {(["", "triple", "shield"] as const).map((c) => {
                const out = c !== "" && chipsLeft[c] < 1 && initial.chip !== c;
                const on = chip === c;
                return (
                  <button
                    key={c || "none"}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on ? 0 : -1}
                    disabled={out}
                    onClick={() => setChip(c)}
                    className={`flex min-h-16 w-full items-center gap-3 border-t border-line px-4 text-left transition-colors disabled:opacity-40 ${on ? "bg-volt/10" : "hover:bg-pitch"}`}
                  >
                    <Icon name={c === "triple" ? "triple" : c === "shield" ? "shield" : "none"} size={24} className={on ? "text-volt" : "text-soft"} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold">{c ? CHIP_TEXT[c][0] : "No boost"}</span>
                      <span className="block text-[13px] text-soft">{c ? (out ? (c === "triple" ? "Used. A week's top score in a league wins it back" : `Used in ${seasonWeeks}`) : CHIP_TEXT[c][1]) : "Keep them for later"}</span>
                    </span>
                    <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-volt bg-volt text-ink" : "border-edge"}`}>
                      {on && <Icon name="check" size={14} className="tick" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {tieBreak && (
              <label className="mt-6 block pb-5">
                <span className="block text-[16px] font-semibold">Guess {tieBreak}&apos;s weekly move</span>
                <span className="mt-1 block text-[14px] text-soft">The closest guess wins a tie.</span>
                <span className="mt-3 flex max-w-60 items-center gap-2">
                  <input name="guess" type="number" inputMode="decimal" step="0.1" min={-100} max={1000} value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="2.5" className={`${field} num`} />
                  <span className="text-[18px] font-semibold">%</span>
                </span>
              </label>
            )}
            </details>
          </section>
        )}

        {inPlay.length < lists.length && step === 0 && (
          <p className="mt-3 text-[13px] text-soft">
            {lists.filter((l) => !l.assets.length).map((l) => l.title).join(" and ")} {lists.length - inPlay.length === 1 ? "is" : "are"} out this week. Everyone
            picks {inPlay.length}.
          </p>
        )}
      </div>

      {inPlay.map((l) => picks[l.slot] && <input key={l.slot} type="hidden" name={l.slot} value={picks[l.slot]} />)}
      {captain && <input type="hidden" name="captain" value={captain} />}
      {vice && <input type="hidden" name="vice" value={vice} />}
      <input type="hidden" name="round" value={round} />
      <input type="hidden" name="chip" value={chip} />
      {join && <input type="hidden" name="join" value={join} />}

      {/*
        The rail on a wide screen: one window with your five, the clock and the next step. The button is a single element
        shared with the phone, so below lg the panel's box dissolves (`contents`) and only the pinned button shows; for
        the same reason the title is drawn here, hidden on a phone, rather than through Panel's `title`.
      */}
      <Panel className="max-lg:contents lg:sticky lg:top-24">
        <h2 className="mb-3 hidden min-h-8 items-center text-[18px] font-semibold lg:flex">Your five</h2>
        <ul className="-mx-5 hidden lg:block">
          {inPlay.map((l, i) => {
            const a = pick(l);
            const role = roleOf(l.slot);
            return (
              <li key={l.slot}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={step === i ? "step" : undefined}
                  className={`flex h-12 w-full items-center gap-3 border-t border-line px-5 text-left transition-colors ${step === i ? "bg-raised" : "hover:bg-raised"}`}
                >
                  <span className="w-[92px] shrink-0 text-[14px] text-soft">{SHORT[l.slot]}</span>
                  {a ? (
                    <>
                      <Coin src={a.image} name={a.name} size={24} ring={role} />
                      <span className="mono min-w-0 flex-1 truncate text-[15px] font-semibold">${a.symbol}</span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true" className="size-6 shrink-0 rounded-full border border-dashed border-edge" />
                      <span className="flex-1 text-[15px] text-soft">Not picked</span>
                    </>
                  )}
                  {role && (
                    <span className={`shrink-0 text-[14px] font-semibold ${role === "captain" ? "text-volt" : "text-chalk"}`}>
                      {role === "captain" ? `Captain ${chip === "triple" ? "×3" : "×2"}` : "Backup"}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => (firstGap(picks) >= 0 ? setHint("Pick all five first.") : go(ROLES))}
              aria-current={step === ROLES ? "step" : undefined}
              className={`flex h-12 w-full items-center gap-3 border-t border-line px-5 text-left transition-colors ${step === ROLES ? "bg-raised" : "hover:bg-raised"}`}
            >
              <span className="w-[92px] shrink-0 text-[14px] text-soft">Captain</span>
              {captainCoin ? (
                <>
                  <Coin src={captainCoin.image} name={captainCoin.name} size={24} ring="captain" />
                  <span className="mono min-w-0 flex-1 truncate text-[15px] font-semibold">${captainCoin.symbol}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true" className="size-6 shrink-0 rounded-full border border-dashed border-edge" />
                  <span className="flex-1 text-[15px] text-soft">Not chosen</span>
                </>
              )}
            </button>
          </li>
        </ul>
        <p className="-mx-5 hidden h-12 items-center justify-between border-t border-line px-5 text-[15px] text-soft lg:flex">
          Closes in <Countdown until={until} from={from} className="text-chalk" />
        </p>

        {/*
          The next step: pinned above the tab bar on a phone so it is always under the thumb; at the foot of the rail on
          a wide screen. It is only there when there is a step to take or something to say.
        */}
        {/* On a phone the five are always in reach: they sit in a dock above the tab bar, and the next step joins them when there is one. */}
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-night px-(--gutter) pt-2 pb-2 lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:pt-2">
          <div className="mx-auto max-w-md">
            {(hint || state.error) && (
              <p role="alert" className="mb-2 text-center text-[15px] font-semibold text-down">
                {hint || state.error}
              </p>
            )}
            <div className="flex gap-0.5 rounded-[14px] bg-chalk/8 p-1 lg:hidden">
              {inPlay.map((l, i) => {
                const a = pick(l);
                const role = roleOf(l.slot);
                return (
                  <button
                    key={l.slot}
                    type="button"
                    onClick={() => go(i)}
                    aria-current={step === i ? "step" : undefined}
                    aria-label={a ? `${l.title}: ${a.name}${role === "captain" ? ", captain" : ""}` : `${l.title}: not picked`}
                    className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px] transition-colors ${step === i ? "bg-chalk/16" : ""}`}
                  >
                    {a ? (
                      // Keyed by the pick, so a place pops each time it is filled or changed.
                      <span key={a.key} className="pop flex">
                        <Coin src={a.image} name={a.name} size={26} ring={role} />
                      </span>
                    ) : (
                      <span aria-hidden="true" className="size-[26px] rounded-full border border-dashed border-edge" />
                    )}
                    <span className={`w-full truncate px-0.5 text-center text-[12px] leading-4 ${a ? "mono font-semibold text-chalk" : step === i ? "text-chalk" : "text-soft"}`}>
                      {a ? `$${a.symbol}` : DOCK[l.slot]}
                    </span>
                  </button>
                );
              })}
            </div>
            {(step === FINISH || ready) && (
              <div className="mt-2 lg:mt-0">
                {step === FINISH ? (
                  <button type="submit" disabled={pending} className={button.primary}>
                    {pending ? "Saving" : join ? "Save and join" : "Save your five"}
                  </button>
                ) : (
                  <button type="button" onClick={next} className={button.primary}>
                    {nextLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </Panel>
    </form>
  );
}

/**
 * Arrow keys move between the options of a group, which is one stop for Tab; Space or Enter chooses. Choosing a pick
 * moves on to the next list, so the arrows only move focus and never choose by themselves.
 */
function roving(e: React.KeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
  if (!step) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])')];
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  items[(at + step + items.length) % items.length].focus();
}

/**
 * Choose the captain, or the vice-captain, from the five. On a wide screen each is a large tile with its name. Each pick
 * keeps its column of `all`, so the vice-captain row lines up under the captain row with the captain's place left empty.
 */
function Roles({ title, lists, all, picks, selected, onPick, tone }: {
  title: string; lists: SlotList[]; all: SlotList[]; picks: Partial<Record<Slot, string>>; selected: Slot | null; onPick: (s: Slot) => void; tone: "captain" | "vice";
}) {
  return (
    <div role="radiogroup" aria-label={title} className="mt-4 grid gap-1 lg:gap-3" style={{ gridTemplateColumns: `repeat(${all.length}, minmax(0, 1fr))` }} onKeyDown={roving}>
      {lists.map((l, i) => {
        const a = l.assets.find((x) => x.key === picks[l.slot]);
        const on = selected === l.slot;
        return (
          <button
            key={l.slot}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!selected && i === 0) ? 0 : -1}
            aria-label={a?.name}
            onClick={() => onPick(l.slot)}
            style={{ gridColumnStart: all.indexOf(l) + 1 }}
            className={`flex flex-col items-center gap-1.5 rounded-[14px] py-2.5 transition-colors lg:rounded-[18px] lg:px-3 lg:py-6 ${on ? (tone === "captain" ? "bg-volt/15" : "bg-chalk/10") : "lg:bg-pitch lg:hover:bg-raised"}`}
          >
            <span className={`flex ${on ? "pop" : ""}`}>
              <Coin src={a?.image} name={a?.name ?? l.slot} size={44} ring={on ? tone : undefined} />
            </span>
            <span className={`mono w-full truncate text-center text-[12px] font-semibold lg:text-[15px] ${on ? "text-chalk" : "text-soft"}`}>${a?.symbol}</span>
            <span className="hidden w-full truncate text-center text-[13px] text-soft lg:block">{a?.name}</span>
          </button>
        );
      })}
    </div>
  );
}
