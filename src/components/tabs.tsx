"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type Tab = { id: string; label: ReactNode; panel: ReactNode };

/**
 * One track of tabs and one panel at a time, so stacked sections take the space of one. The tabs sit together inside
 * a single grey track and the chosen one is a lighter block in it, so a selector never looks like a button: buttons
 * are the shapes that stand alone. The panels are rendered by the server and only shown or hidden here. Arrow keys,
 * Home and End move between tabs, as the tabs pattern expects. `compact` draws a smaller track, for tabs inside a
 * card or another tab. A single section shows without a tab row.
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

  // A track wider than a phone scrolls sideways inside the page's gutter. The compact scroller's own padding (taken
  // back by the margin) holds the tabs' unseen tap areas, so they cannot make it scroll up and down.
  const scroller = compact ? "-my-2 flex overflow-x-auto py-2 [scrollbar-width:none]" : "-mx-4 flex overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0";
  // The track is a tint of white, so it shows on the page and inside a card alike.
  const track = `flex shrink-0 rounded-[12px] bg-chalk/8 ${compact ? "gap-px p-[3px]" : "gap-0.5 p-1"}`;
  // A finger needs 44px: each tab carries an unseen area that reaches it on a phone.
  const size = compact ? "h-7 px-2.5 text-[13px] after:-inset-y-2" : "h-9 px-3.5 text-[14px] after:-inset-y-1";

  return (
    <div className={className}>
      <div className={scroller}>
        <div role="tablist" aria-label={label} className={track}>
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
                className={`relative flex shrink-0 items-center gap-1.5 rounded-[9px] font-semibold whitespace-nowrap transition-colors duration-150 after:absolute after:inset-x-0 lg:after:hidden ${size} ${selected ? "bg-chalk/16 text-chalk" : "text-soft hover:text-chalk"}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${base}-${t.id}-panel`} aria-labelledby={`${base}-${t.id}`} hidden={t.id !== on} className="mt-3">
          {t.panel}
        </div>
      ))}
    </div>
  );
}
