"use client";

import { useSyncExternalStore } from "react";

const FORMATS = {
  date: { day: "numeric", month: "short" },
  day: { day: "numeric" },
  weekday: { weekday: "short" },
  deadline: { weekday: "short", hour: "2-digit", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const still = () => () => {};

/**
 * A moment in the reader's own time zone. The server cannot know the zone, so the page arrives in UTC and the browser
 * swaps in local time as it starts. A deadline says which it is: "Sun 17:00 UTC", then "Sun 18:00 your time".
 */
export function LocalTime({ t, as }: { t: number; as: keyof typeof FORMATS }) {
  const local = useSyncExternalStore(still, () => true, () => false);
  const text = new Intl.DateTimeFormat("en-GB", { ...FORMATS[as], timeZone: local ? undefined : "UTC" }).format(t * 1000).replace(",", "");
  return as === "deadline" ? `${text} ${local ? "your time" : "UTC"}` : text;
}
