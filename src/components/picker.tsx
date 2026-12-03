"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { save } from "@/app/actions";
import { Coin, MovePill, Spark, button } from "@/components/ui";
import { Icon } from "@/components/icons";
import { pointsRange, type Chip, type Slot } from "@/lib/scoring";

export type SlotList = {
  slot: Slot;
  title: string;
  rule: string;
  assets: { key: string; name: string; symbol: string; image: string | null; change7d: number | null; price: number | null; spark: number[] | null }[];
};

type Props = {
  lists: SlotList[];
  initial: { picks: Partial<Record<Slot, string>>; captain: Slot | null; vice: Slot | null; chip: Chip | null; guess: number | null };
  chipsLeft: Record<Chip, number>;
  /** The coin whose weekly change settles level scores. */
  tieBreak: string | null;
  needsNickname: boolean;
  join: string | null;
  /** "3 days 14 hours left": time to the deadline. */
  closes: string;
};

const SHORT: Record<Slot, string> = { blue: "Blue chip", sol: "Solana", new: "New", stock: "Stock", gold: "Gold or fund" };
const CHIP_TEXT: Record<Chip, [string, string]> = {
  triple: ["Triple captain", "Your captain scores ×3 this week"],
  shield: ["Shield", "Your worst pick scores at least 5.5"],
};
const field = "h-12 w-full rounded-[12px] border border-edge bg-night px-3 text-[16px] text-chalk placeholder:text-soft/60 focus:border-volt";

/**
 * Picking as a market app would do it: one step on screen at a time. A step for each list, then captain and
 * vice-captain, then the chip and save. The chips along the top say where you are and what you have picked;
 * the white button at the bottom is always the next step.
 */
export function Picker({ lists, initial, chipsLeft, tieBreak, needsNickname, join, closes }: Props) {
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
  const [state, action, pending] = useActionState(save, { error: "" });
  const list = inPlay[step];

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
    step < ROLES - 1 ? `Next: ${SHORT[inPlay[step + 1].slot]}` : step === ROLES - 1 ? "Next: captain" : step === ROLES ? "Next: chip and save" : null;

  return (
    <form action={action} onSubmit={check} className="pb-24">
      <div className="flex min-h-12 items-center justify-between">
        {step > 0 ? (
          <button type="button" onClick={() => go(step - 1)} aria-label="Back" className="-ml-2 flex size-11 items-center justify-center rounded-full active:bg-raised">
            <Icon name="left" size={24} />
          </button>
        ) : (
          <Link href="/" aria-label="Back to this week" className="-ml-2 flex size-11 items-center justify-center rounded-full active:bg-raised">
            <Icon name="left" size={24} />
          </Link>
        )}
        <p className="num text-[15px] text-soft">Closes in {closes.replace(" left", "")}</p>
      </div>

      {/* Where you are and what you have picked. Each chip jumps to its list. */}
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {inPlay.map((l, i) => {
          const a = l.assets.find((x) => x.key === picks[l.slot]);
          const on = step === i;
          return (
            <button
              key={l.slot}
              type="button"
              onClick={() => go(i)}
              aria-current={on ? "step" : undefined}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors ${on ? "bg-volt text-ink" : "border border-[#333] text-chalk"}`}
            >
              {a && <Coin src={a.image} name={a.name} size={20} />}
              {a ? <span className="mono">${a.symbol}</span> : SHORT[l.slot]}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => (firstGap(picks) >= 0 ? setHint("Pick all five first.") : go(ROLES))}
          aria-current={step >= ROLES ? "step" : undefined}
          className={`flex h-10 shrink-0 items-center rounded-full px-3.5 text-[14px] font-semibold transition-colors ${step >= ROLES ? "bg-volt text-ink" : "border border-[#333] text-chalk"}`}
        >
          Captain
        </button>
      </div>

      {list && (
        <section key={list.slot} className="rise mt-5">
          <h2 className="display text-[40px]">{list.title}</h2>
          <p className="mt-1 text-[15px] text-soft">
            Pick one. Points come from where it finishes in this list this week: first scores {pointsRange(list.assets.length)[0]}, last scores{" "}
            {pointsRange(list.assets.length)[1]}.
          </p>
          <details className="mt-1 text-[14px] text-soft">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-volt">How this list is made</summary>
            <p className="pb-2">{list.rule}</p>
          </details>
          <div role="radiogroup" aria-label={list.title} onKeyDown={roving} className="-mx-4 mt-1">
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
                  className={`flex min-h-[68px] w-full items-center gap-3 border-t border-line px-4 text-left transition-colors ${on ? "bg-volt/10" : "hover:bg-pitch active:bg-raised"}`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color] duration-200 ${on ? "border-volt bg-volt text-ink" : "border-edge"}`}
                  >
                    {on && <Icon name="check" size={14} className="tick" />}
                  </span>
                  <Coin src={a.image} name={a.name} size={36} solana={list.slot === "sol" || list.slot === "new"} />
                  <span className="min-w-0 flex-1">
                    <span className="mono block truncate text-[16px] font-semibold">${a.symbol}</span>
                    <span className="block truncate text-[13px] text-soft">{a.name}</span>
                  </span>
                  <Spark values={a.spark} width={52} height={24} />
                  <MovePill value={a.change7d} />
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[13px] text-soft">Moves are over the last 7 days.</p>
        </section>
      )}

      {step === ROLES && (
        <section className="rise mt-5">
          <h2 className="display text-[40px]">Captain</h2>
          <p className="mt-1 text-[15px] text-soft">{chip === "triple" ? "Your captain scores ×3 this week." : "Your captain scores double."}</p>
          <Roles title="Captain" lists={inPlay} picks={picks} selected={captain} onPick={makeCaptain} tone="captain" />
          {captain && (
            <>
              <h3 className="mt-8 text-[22px] font-semibold">Vice-captain</h3>
              <p className="mt-1 text-[15px] text-soft">Takes over if your captain has no price at the deadline.</p>
              <Roles
                title="Vice-captain"
                lists={inPlay.filter((l) => l.slot !== captain)}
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
        <section className="rise mt-5">
          <h2 className="display text-[40px]">Your five</h2>
          <ul className="mt-4 flex justify-between">
            {inPlay.map((l) => {
              const a = l.assets.find((x) => x.key === picks[l.slot]);
              const role = captain === l.slot ? "captain" : vice === l.slot ? "vice" : undefined;
              return (
                <li key={l.slot} className="flex w-[19%] flex-col items-center gap-1.5">
                  <span className="relative flex">
                    <Coin src={a?.image} name={a?.name ?? l.slot} size={48} ring={role} solana={l.slot === "sol" || l.slot === "new"} />
                    {role && (
                      // Top right: the bottom right corner carries the Solana badge on Solana picks.
                      <span className={`absolute -top-1 -right-1 rounded-md px-1 text-[12px] font-black ${role === "captain" ? "bg-volt text-ink" : "bg-chalk text-ink"}`}>
                        {role === "captain" ? (chip === "triple" ? "×3" : "×2") : "V"}
                      </span>
                    )}
                  </span>
                  <span className="mono w-full truncate text-center text-[12px] font-semibold">${a?.symbol}</span>
                </li>
              );
            })}
          </ul>

          <h3 className="mt-8 text-[22px] font-semibold">Chip</h3>
          <p className="mt-1 text-[15px] text-soft">Each chip once a season of four weeks.</p>
          <div role="radiogroup" aria-label="Chip" onKeyDown={roving} className="-mx-4 mt-2">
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
                    <span className="block text-[16px] font-semibold">{c ? CHIP_TEXT[c][0] : "No chip"}</span>
                    <span className="block text-[13px] text-soft">{c ? (out ? "Played this season" : CHIP_TEXT[c][1]) : "Keep them for later"}</span>
                  </span>
                  <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-volt bg-volt text-ink" : "border-edge"}`}>
                    {on && <Icon name="check" size={14} className="tick" />}
                  </span>
                </button>
              );
            })}
          </div>

          {tieBreak && (
            <label className="mt-8 block">
              <span className="block text-[22px] font-semibold">Tie-break</span>
              <span className="mt-1 block text-[15px] text-soft">{tieBreak}&apos;s change by the end of the week. If points are level, the closer guess wins. Optional.</span>
              <span className="mt-3 flex items-center gap-2">
                <input name="guess" type="number" inputMode="decimal" step="0.1" min={-100} max={1000} defaultValue={initial.guess ?? ""} placeholder="2.5" className={`${field} num w-32`} />
                <span className="text-[18px] font-semibold">%</span>
              </span>
            </label>
          )}

          {needsNickname && (
            <label className="mt-8 block">
              <span className="block text-[22px] font-semibold">Your nickname</span>
              <span className="mt-1 block text-[15px] text-soft">Shown in tables. No account, email or wallet.</span>
              <input name="nickname" required minLength={2} maxLength={20} autoComplete="nickname" className={`mt-3 ${field}`} />
            </label>
          )}
        </section>
      )}

      {inPlay.map((l) => picks[l.slot] && <input key={l.slot} type="hidden" name={l.slot} value={picks[l.slot]} />)}
      {captain && <input type="hidden" name="captain" value={captain} />}
      {vice && <input type="hidden" name="vice" value={vice} />}
      <input type="hidden" name="chip" value={chip} />
      {join && <input type="hidden" name="join" value={join} />}

      {inPlay.length < lists.length && step === 0 && (
        <p className="mt-3 text-[13px] text-soft">
          {lists.filter((l) => !l.assets.length).map((l) => l.title).join(" and ")} {lists.length - inPlay.length === 1 ? "is" : "are"} out this week, so
          everyone picks {inPlay.length}.
        </p>
      )}

      {/* The next step, pinned above the tab bar so it is always under the thumb. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 bg-night px-4 pt-2 pb-3">
        <div className="mx-auto max-w-md">
          {(hint || state.error) && (
            <p role="alert" className="mb-2 text-center text-[15px] font-semibold text-down">
              {hint || state.error}
            </p>
          )}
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
      </div>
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

/** Choose the captain, or the vice-captain, from the five. */
function Roles({ title, lists, picks, selected, onPick, tone }: {
  title: string; lists: SlotList[]; picks: Partial<Record<Slot, string>>; selected: Slot | null; onPick: (s: Slot) => void; tone: "captain" | "vice";
}) {
  return (
    <div role="radiogroup" aria-label={title} className="mt-4 flex justify-between gap-1" onKeyDown={roving}>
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
            className={`flex w-[19%] flex-col items-center gap-1.5 rounded-[14px] py-2.5 transition-colors ${on ? (tone === "captain" ? "bg-volt/15" : "bg-chalk/10") : ""}`}
          >
            <span className={`flex ${on ? "pop" : ""}`}>
              <Coin src={a?.image} name={a?.name ?? l.slot} size={44} ring={on ? tone : undefined} />
            </span>
            <span className={`mono w-full truncate text-center text-[12px] font-semibold ${on ? "text-chalk" : "text-soft"}`}>${a?.symbol}</span>
          </button>
        );
      })}
    </div>
  );
}
