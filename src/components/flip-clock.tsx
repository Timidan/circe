"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { clock, useSecondsLeft } from "@/components/countdown";

const two = (n: number) => String(n).padStart(2, "0");

/**
 * One card of a split-flap board. When its character changes, the top half folds down over the hinge showing the old
 * character, then the bottom half falls into place showing the new one, with a small bounce as it lands. The resting
 * state is always the current character, so with motion turned off it simply changes.
 */
function Flap({ value }: { value: string }) {
  const [s, setS] = useState({ prev: value, next: value, n: 0 });
  // A new value starts a new flip; the old one stays on the halves that have not turned yet.
  if (s.next !== value) setS({ prev: s.next, next: value, n: s.n + 1 });
  const fold = useRef<HTMLSpanElement>(null);
  const fall = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!s.n || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    fold.current?.animate([{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }], { duration: 240, easing: "cubic-bezier(0.55, 0, 0.85, 0.35)" });
    fall.current?.animate([{ transform: "rotateX(90deg)" }, { transform: "rotateX(-8deg)", offset: 0.82 }, { transform: "rotateX(0deg)" }], {
      duration: 320,
      delay: 240,
      easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
      fill: "backwards",
    });
  }, [s.n]);

  const half = "absolute inset-x-0 h-1/2 overflow-hidden bg-raised [backface-visibility:hidden]";
  const glyph = (ch: string, lower?: boolean) => (
    <span className="absolute inset-x-0 flex h-[200%] items-center justify-center" style={{ top: lower ? "-100%" : 0 }}>
      {ch}
    </span>
  );
  return (
    <span className="relative block [perspective:3em]" style={{ width: "0.74em", height: "1.16em" }}>
      <span className={`${half} top-0 rounded-t-[0.12em]`}>{glyph(s.next)}</span>
      <span className={`${half} bottom-0 rounded-b-[0.12em]`}>{glyph(s.prev, true)}</span>
      <span ref={fold} className={`${half} top-0 origin-bottom rounded-t-[0.12em]`} style={{ transform: "rotateX(-90deg)" }}>
        {glyph(s.prev)}
      </span>
      <span ref={fall} className={`${half} bottom-0 origin-top rounded-b-[0.12em]`}>
        {glyph(s.next, true)}
      </span>
      {/* The hinge. */}
      <span className="absolute inset-x-0 top-1/2 h-[0.03em] -translate-y-1/2 bg-night" />
    </span>
  );
}

/**
 * The countdown as a split-flap board: days, hours, minutes and seconds, two cards each, with the unit under each pair.
 * Size it with a font size on `className`. Screen readers get the plain clock once; the cards are decoration.
 */
export function FlipClock({ until, from, className = "" }: { until: number; from: number; className?: string }) {
  const left = useSecondsLeft(until, from);
  const d = Math.floor(left / 86_400);
  const groups: [string, string][] = [
    ...(d ? [[two(d), d === 1 ? "day" : "days"] as [string, string]] : []),
    [two(Math.floor((left % 86_400) / 3600)), "hours"],
    [two(Math.floor((left % 3600) / 60)), "min"],
    [two(left % 60), "sec"],
  ];
  return (
    <span role="timer" className={`num inline-flex font-medium tracking-[-0.02em] ${className}`}>
      <span className="sr-only">{clock(left)}</span>
      <span aria-hidden="true" className="flex items-start gap-[0.22em]">
        {groups.map(([digits, unit]) => (
          <span key={unit === "day" ? "days" : unit} className="flex flex-col items-center">
            <span className="flex gap-[0.05em]">
              {[...digits].map((ch, i) => (
                <Flap key={i} value={ch} />
              ))}
            </span>
            <span className="mt-2 text-[13px] font-normal tracking-normal text-soft">{unit}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
