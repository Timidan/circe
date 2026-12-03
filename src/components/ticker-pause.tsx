"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";

/** Moving content needs a way to stop it. Hover pauses the ticker on a computer; this button does it everywhere. */
export function TickerPause() {
  const [paused, setPaused] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={paused}
      aria-label={paused ? "Play the price ticker" : "Pause the price ticker"}
      onClick={(e) => {
        const next = !paused;
        setPaused(next);
        e.currentTarget.closest(".ticker")?.toggleAttribute("data-paused", next);
      }}
      className="absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-center border-l border-line bg-pitch text-soft hover:text-chalk"
    >
      <Icon name={paused ? "play" : "pause"} size={16} />
    </button>
  );
}
