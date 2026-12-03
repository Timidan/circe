"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type Tab = { id: string; label: ReactNode; panel: ReactNode };

/**
 * One row of pill tabs and one panel at a time, so stacked sections take the space of one. The panels are rendered by
 * the server and only shown or hidden here. Arrow keys, Home and End move between tabs, as the tabs pattern expects.
 * `compact` draws smaller pills on one line, for tabs inside a card. A single section shows without a tab row.
 */
export function Tabs({ label, tabs, className = "", compact }: { label: string; tabs: Tab[]; className?: string; compact?: boolean }) {
  const [chosen, setOn] = useState(tabs[0]?.id);
  // A refresh can take the chosen tab away (a week's matches end): show the first one rather than nothing.
  const on = tabs.some((t) => t.id === chosen) ? chosen : tabs[0]?.id;
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  if (tabs.length === 1)
    return (
      <div className={className}>
        <h2 className="mb-2 text-[22px] font-semibold">{tabs[0].label}</h2>
        {tabs[0].panel}
      </div>
    );

  function onKey(e: KeyboardEvent, i: number) {
    const last = tabs.length - 1;
    const to = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (to < 0) return;
    e.preventDefault();
    setOn(tabs[to].id);
    refs.current[to]?.focus();
  }

  // On a phone the full-size row scrolls sideways and the next tab peeks past the edge.
  // The compact row's own padding (taken back by the margin) holds the tabs' unseen tap areas, so they cannot make it scroll up and down.
  const row = compact ? "-my-2 flex gap-1.5 overflow-x-auto py-2 [scrollbar-width:none]" : "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0";
  // A finger needs 44px: full-size tabs are that tall on a phone; compact ones look 32px and carry an unseen 44px area.
  const size = compact ? "relative h-8 px-3 text-[13px] after:absolute after:inset-x-0 after:-inset-y-[7px] lg:after:hidden" : "h-11 px-4 text-[14px] lg:h-10";

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className={row}>
        {tabs.map((t, i) => {
          const selected = t.id === on;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-${t.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setOn(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full font-semibold transition-[background-color,color,scale] duration-150 active:scale-[0.96] ${size} ${selected ? "bg-volt text-ink" : "border border-[#333] text-chalk hover:bg-raised"}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${base}-${t.id}-panel`} aria-labelledby={`${base}-${t.id}`} hidden={t.id !== on} className="mt-3">
          {t.panel}
        </div>
      ))}
    </div>
  );
}
