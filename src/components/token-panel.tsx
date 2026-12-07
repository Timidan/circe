"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Attribution, Coin, MovePill, Spark } from "@/components/ui";
import { ordinal, percent, usd } from "@/lib/time";

// Any asset, opened: its price, its last 7 days, the rule of its list, and where it stands this week. A sheet from the
// foot of a phone; a drawer down the right of a wide screen. One panel serves every card and row on the page.

type Detail = {
  name: string; symbol: string; image: string | null; slot: string; list: string; rule: string; note: string | null;
  price: number | null; change_7d: number | null; spark: number[] | null; link: string | null;
  week: null | {
    round: number; final: boolean; start: number | null; price: number | null; moved: number | null; at: number | null; size: number; points: number | null;
    picked: number; best: { name: string; moved: number; self: boolean } | null; middle: number | null;
  };
};

const Open = createContext<((round: number, key: string) => void) | null>(null);

/** Wraps the pages whose cards and rows can open the panel. */
export function TokenPanel({ children }: { children: ReactNode }) {
  const [at, setAt] = useState<{ round: number; key: string } | null>(null);
  const [got, setGot] = useState<{ id: string; detail: Detail | null } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = at ? `${at.round}:${at.key}` : null;
  const loaded = got && got.id === id ? got : null;
  const d = loaded?.detail;

  useEffect(() => {
    if (!at || !id) return;
    let current = true;
    fetch(`/api/assets?round=${at.round}&key=${encodeURIComponent(at.key)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Detail>) : null))
      .catch(() => null)
      .then((detail) => current && setGot({ id, detail }));
    return () => {
      current = false;
    };
  }, [at, id]);
  useEffect(() => {
    const el = dialog.current;
    if (at && el && !el.open) el.showModal();
    if (!at && el?.open) el.close();
  }, [at]);

  const row = "flex min-h-12 items-center justify-between gap-4 border-t border-line text-[15px]";
  const facts = d?.note?.split(/[.,] /).map((f) => f.trim().replace(/\.$/, "")).filter(Boolean) ?? [];
  const w = d?.week;
  return (
    <Open value={(round, key) => setAt({ round, key })}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="token-title"
        onCancel={(e) => {
          e.preventDefault();
          setAt(null);
        }}
        onClick={(e) => e.target === e.currentTarget && setAt(null)}
        className="m-0 mx-auto mt-auto max-h-none w-full max-w-md bg-transparent p-0 text-chalk backdrop:bg-night/80 lg:my-0 lg:mr-0 lg:h-dvh"
      >
        {at && (
          <div className="flex max-h-[88dvh] flex-col overflow-y-auto rounded-t-[28px] bg-pitch p-5 pb-8 lg:h-full lg:max-h-none lg:rounded-none lg:rounded-l-[28px]">
            <div className="flex items-center gap-3">
              {d && <Coin src={d.image} name={d.name} size={48} solana={d.slot === "sol" || d.slot === "new"} />}
              <div className="min-w-0 flex-1">
                <h2 id="token-title" className="truncate text-[20px] font-bold">
                  {d ? d.name : loaded ? "Not found" : "Loading"}
                </h2>
                {d && (
                  <p className="truncate text-[14px] text-soft">
                    <span className="mono">${d.symbol}</span> · {d.list}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setAt(null)} aria-label="Close" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line">
                <Icon name="close" size={18} />
              </button>
            </div>

            {loaded && !d && <p className="mt-4 text-[15px] text-soft">This asset could not be loaded. Close and try again.</p>}

            {d && (
              <>
                <div className="mt-5 flex items-end justify-between gap-3">
                  <p className="mono text-[34px] leading-none">{d.price != null ? usd(d.price) : "No price"}</p>
                  <MovePill value={d.change_7d} />
                </div>
                <Spark values={d.spark} stretch width={400} height={132} className="mt-4" />
                {d.spark && d.spark.length > 1 && (
                  <p className="mono mt-2 flex justify-between text-[13px] text-soft">
                    <span>Low {usd(Math.min(...d.spark))}</span>
                    <span className="font-sans">Last 7 days</span>
                    <span>High {usd(Math.max(...d.spark))}</span>
                  </p>
                )}

                {w && (
                  <section className="mt-6">
                    <h3 className="pb-2 text-[16px] font-semibold">
                      Week {w.round}
                      <span className={`ml-2 font-normal ${w.final ? "text-soft" : "text-volt"}`}>{w.final ? "Final" : "Live"}</span>
                    </h3>
                    <p className={row}>
                      <span className="text-soft">Place in its list</span>
                      <span className="num font-semibold">{w.at != null ? `${ordinal(w.at)} of ${w.size}` : "No price"}</span>
                    </p>
                    <p className={row}>
                      <span className="text-soft">Points for that place</span>
                      <span className="num font-semibold">{w.points ?? "None"}</span>
                    </p>
                    <p className={row}>
                      <span className="text-soft">Since the deadline</span>
                      <span className="mono text-right">
                        {w.start != null && w.price != null ? `${usd(w.start)} → ${usd(w.price)}` : ""}
                        {w.moved != null && <span className={`ml-2 font-semibold ${w.moved >= 0 ? "text-up" : "text-down"}`}>{percent(w.moved * 100)}</span>}
                      </span>
                    </p>
                    {w.best && w.middle != null && (
                      <p className={row}>
                        <span className="text-soft">{w.best.self ? "Best in its list" : "Best in the list"}</span>
                        <span className="min-w-0 truncate text-right">
                          {w.best.self ? "This one" : `${w.best.name} ${percent(w.best.moved * 100)}`}
                          <span className="text-soft"> · middle {percent(w.middle * 100)}</span>
                        </span>
                      </p>
                    )}
                    <p className={row}>
                      <span className="text-soft">Picked by</span>
                      <span className="num font-semibold">
                        {w.picked} {w.picked === 1 ? "squad" : "squads"}
                      </span>
                    </p>
                  </section>
                )}

                {facts.length > 0 && (
                  <section className="mt-6">
                    <h3 className="pb-2 text-[16px] font-semibold">From Coingecko</h3>
                    <ul>
                      {facts.map((f) => (
                        <li key={f} className={`${row} justify-start`}>
                          {f[0].toUpperCase() + f.slice(1)}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="mt-6">
                  <h3 className="text-[16px] font-semibold">How this list is made</h3>
                  <p className="mt-1 text-[14px] text-soft">{d.rule}</p>
                </section>

                <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-soft">
                  {d.link && (
                    <a href={d.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-volt">
                      {d.name} on Coingecko
                      <Icon name="external" size={16} />
                    </a>
                  )}
                  <Attribution />
                </p>
              </>
            )}
          </div>
        )}
      </dialog>
    </Open>
  );
}

/** A card or a row that opens the panel for one asset. Outside a `TokenPanel` it is plain content. */
export function TokenLink({ round, assetKey, className = "", children }: { round: number; assetKey: string; className?: string; children: ReactNode }) {
  const open = useContext(Open);
  if (!open) return <span className={className}>{children}</span>;
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => open(round, assetKey)} className={className}>
      {children}
    </button>
  );
}
