"use client";

import { useEffect, useState } from "react";

export type RolledPick = { name: string; image: string | null };

// The middle line of the landing headline. At rest it is the plain words. Once the page is running it rolls
// through real picks from this week's lists, so the line shows what you pick instead of listing it.
// The ticker's pause button holds it. Under reduced motion it stays on the words. A screen reader is given the
// plain sentence and none of the rolling.
const HOLD = 2400; // how long each pick stays, in milliseconds: long enough to read a name

export function RollingPick({ words, spoken, picks }: { words: string; spoken: string; picks: RolledPick[] }) {
  // Face 0 is the words; faces 1 and up are the picks. `left` is the face on its way out.
  const [{ at, left }, set] = useState({ at: 0, left: -1 });
  const count = picks.length;
  useEffect(() => {
    if (!count || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tape = document.querySelector(".ticker");
    const id = setInterval(() => {
      if (document.hidden || tape?.hasAttribute("data-paused")) return;
      set(({ at }) => ({ at: at >= count ? 1 : at + 1, left: at }));
    }, HOLD);
    return () => clearInterval(id);
  }, [count]);
  const place = (face: number) => (face === at ? undefined : face === left ? "above" : "below");
  return (
    <>
      {/* Every face is in the page from the start, so a logo is already loaded when its turn comes. */}
      <span className="roll" aria-hidden="true">
        <span className={place(0)}>{words}</span>
        {picks.map((pick, i) => (
          <span key={i} className={place(i + 1)}>
            {pick.image && (
              // eslint-disable-next-line @next/next/no-img-element -- already resized by the server; sized here in ems to follow the headline
              <img src={pick.image} alt="" className="size-[0.8em] shrink-0 rounded-full bg-raised object-cover ring-1 ring-white/10" />
            )}
            {pick.name}
          </span>
        ))}
      </span>
      <span className="sr-only">{spoken} </span>
    </>
  );
}
