import { Countdown } from "@/components/countdown";
import { Icon } from "@/components/icons";
import { LocalTime } from "@/components/local-time";
import { SolanaMark } from "@/components/ui";
import { now } from "@/lib/db";
import type { Round } from "@/lib/rounds";
import { explorerUrl, networkName } from "@/lib/seal";
import { short } from "@/lib/time";

// A week from its deadline to its sealed result, in the order it happens. The two steps written to Solana carry their
// real transaction, so the chain is something a player can open, not a line of small print.

type State = "done" | "now" | "next";

/** A step's mark. Its state is also said in words on the row; the shape only repeats it. */
function Mark({ state }: { state: State }) {
  return (
    <span
      aria-hidden="true"
      className={`relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full ${state === "done" ? "bg-chalk text-ink" : state === "now" ? "border-2 border-volt bg-night" : "border-2 border-dashed border-edge bg-night"}`}
    >
      {state === "done" && <Icon name="check" size={14} />}
    </span>
  );
}

/** A transaction on Solana as a link: Solana's mark, the short signature, and the way out to the explorer. */
function Tx({ tx, pending }: { tx: string | null; pending: boolean }) {
  if (!tx) return <span className="text-[13px] text-soft">{pending ? "Sending" : "Written when this step is reached"}</span>;
  return (
    <a href={explorerUrl(tx)} target="_blank" rel="noreferrer" className="-my-2 inline-flex min-h-11 items-center gap-2 text-[13px] text-soft transition-colors hover:text-chalk">
      <SolanaMark size={14} />
      <span className="mono">{short(tx, 8, 6)}</span>
      <span className="font-semibold text-up">Confirmed</span>
      <Icon name="external" size={15} />
    </a>
  );
}

export function Timeline({ round, squads, className = "" }: { round: Round; squads?: number; className?: string }) {
  const open = round.status === "open";
  const live = round.status === "live";
  const final = round.status === "final";
  const network = networkName();
  const on = `on Solana${network ? ` ${network.toLowerCase()}` : ""}`;
  const count = round.seal_count ?? squads;
  const time = (t: number) => (
    <span className="shrink-0 text-[13px] text-soft">
      <LocalTime t={t} as="date" /> · <LocalTime t={t} as="deadline" />
    </span>
  );
  const steps: { key: string; state: State; title: string; side?: React.ReactNode; under?: React.ReactNode }[] = [
    {
      key: "lock", state: open ? "now" : "done", title: open ? "Picks close" : "Picks closed", side: time(round.starts_at),
      under: open ? <>In <Countdown until={round.starts_at} from={now()} className="text-chalk" /></> : count != null ? `${count} ${count === 1 ? "squad" : "squads"} fixed` : null,
    },
    { key: "seal", state: round.seal_tx ? "done" : "next", title: `Entries sealed ${on}`, under: <Tx tx={round.seal_tx} pending={!open && !!round.seal_root} /> },
    {
      key: "play", state: live ? "now" : final ? "done" : "next", title: live ? "Scoring, live" : final ? "Scored for 7 days" : "Scoring for 7 days",
      under: live ? <>Ends in <Countdown until={round.ends_at} from={now()} className="text-chalk" /></> : null,
    },
    { key: "final", state: final ? "done" : "next", title: final ? "Final result" : "Final result", side: time(round.ends_at) },
    { key: "results", state: round.results_tx ? "done" : "next", title: `Results sealed ${on}`, under: <Tx tx={round.results_tx} pending={final && !!round.results_root} /> },
  ];
  return (
    <ol className={className}>
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
          {/* The line down to the next step, behind the marks. */}
          {i < steps.length - 1 && <span aria-hidden="true" className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-line" />}
          <Mark state={s.state} />
          <div className="min-w-0 flex-1">
            <p className="flex min-h-6 flex-wrap items-center justify-between gap-x-3">
              <span className={`text-[15px] font-semibold ${s.state === "next" ? "text-soft" : ""}`}>
                {s.title}
                {s.state === "now" && <span className="sr-only"> (now)</span>}
              </span>
              {s.side}
            </p>
            {s.under && <p className="text-[13px] text-soft">{s.under}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
