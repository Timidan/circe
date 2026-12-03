"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const two = (n: number) => String(n).padStart(2, "0");

/** "3d 13:42:07", or "13:42:07" in the last day. */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86_400);
  return `${d ? `${d}d ` : ""}${two(Math.floor((s % 86_400) / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

/**
 * Seconds left until `until`, ticking every second. `from` is the server's time when the page was made, so the first
 * paint matches the server and a phone with a wrong clock still counts to the real deadline. At zero the page reloads
 * its data, so the week moves on without a manual refresh.
 */
export function useSecondsLeft(until: number, from: number) {
  const router = useRouter();
  const [now, setNow] = useState(from);
  useEffect(() => {
    const skew = from - Date.now() / 1000;
    const tick = () => setNow(Math.floor(Date.now() / 1000 + skew));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [from]);
  const done = now >= until;
  useEffect(() => {
    if (done) router.refresh();
  }, [done, router]);
  return Math.max(0, until - now);
}

/** A clock that counts down to `until` as text: "3d 13:42:07". */
export function Countdown({ until, from, className = "" }: { until: number; from: number; className?: string }) {
  const left = useSecondsLeft(until, from);
  return (
    <span role="timer" className={`num ${className}`}>
      {clock(left)}
    </span>
  );
}
