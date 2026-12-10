import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Icon } from "@/components/icons";
import { Coin, Disclaimer, Section, SolanaMark, title } from "@/components/ui";
import { explorerUrl } from "@/lib/seal";
import { ordinal } from "@/lib/time";
import { recordOf } from "@/lib/views";

// A player's record, for anyone they share it with: every week they entered once it locked, how it finished, and the
// Solana transactions that fixed the entries and the results. Their calls, checkable by anyone.

type Params = { params: Promise<{ nickname: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const r = await recordOf(decodeURIComponent((await params).nickname));
  if (!r) return { title: "circe" };
  const title = `${r.nickname}'s record on circe: ${r.summary.weeks} ${r.summary.weeks === 1 ? "week" : "weeks"}, best ${r.summary.best ? ordinal(r.summary.best) : "none yet"}`;
  return { title, description: "Every week's five, its place and points, sealed on Solana.", openGraph: { title, siteName: "circe", type: "profile" } };
}

export default async function Record({ params }: Params) {
  await connection();
  const r = await recordOf(decodeURIComponent((await params).nickname));
  if (!r) notFound();
  const { summary: s } = r;
  const row = "flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3";
  return (
    <main className="max-w-3xl">
      <h1 className={title}>{r.nickname}</h1>
      <p className="mt-3 text-[17px] text-soft">
        {s.weeks === 0 ? (
          "No finished or live weeks yet."
        ) : (
          <>
            {s.weeks} {s.weeks === 1 ? "week" : "weeks"} played, best <span className="text-chalk">{ordinal(s.best!)}</span>
            {s.wins ? <>, {s.wins} {s.wins === 1 ? "win" : "wins"}</> : null}
            {s.top3 ? <>, {s.top3} in the top three</> : null}, <span className="text-chalk">{s.points}</span> points in all.
          </>
        )}
      </p>

      {r.trophies.length ? (
        <Section className="mt-10">
          <h2 className="text-lg font-medium">Trophies</h2>
          {r.trophies.map((t) => (
            <div key={`${t.round_id}-${t.league_id}-${t.kind}`} className={row}>
              <Icon name="leagues" size={18} />
              <span className="flex-1">
                {t.kind === "season" ? "Season" : `Week ${t.round_id}`} winner, {t.league ?? "all of circe"}
              </span>
              <span className="tabular-nums text-soft">{t.points.toFixed(1)}</span>
              {t.mint ? (
                <a href={explorerUrl(t.mint, "address")} className="inline-flex items-center gap-1.5 text-[14px] text-soft hover:text-chalk" target="_blank" rel="noreferrer">
                  <SolanaMark size={13} />
                  Minted
                  <Icon name="external" size={13} />
                </a>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      <Section className="mt-10">
        <h2 className="text-lg font-medium">Weeks</h2>
        {r.weeks.map((w) => (
          <div key={w.round} className={row}>
            <Link href={`/s/${w.squad_id}`} className="min-w-40 flex-1 hover:text-chalk">
              <span className="font-medium">Week {w.round}</span>{" "}
              <span className="text-soft">
                {ordinal(w.place)} of {w.of}
                {w.status === "live" ? ", live" : ""}
              </span>
            </Link>
            <span className="flex -space-x-1.5">
              {w.picks.map((p) => (
                <Coin key={p.slot} src={p.image} name={p.name} size={24} ring={w.captain === p.slot ? "captain" : undefined} />
              ))}
            </span>
            <span className="w-16 text-right tabular-nums">{w.total == null ? "In" : w.total.toFixed(1)}</span>
            {w.seal_tx ? (
              <a href={explorerUrl(w.results_tx ?? w.seal_tx)} className="inline-flex items-center gap-1.5 text-[14px] text-soft hover:text-chalk" target="_blank" rel="noreferrer">
                <SolanaMark size={13} />
                {w.results_tx ? "Result sealed" : "Entry sealed"}
                <Icon name="external" size={13} />
              </a>
            ) : null}
          </div>
        ))}
      </Section>

      <div className="mt-10 border-t border-line pt-5">
        <Disclaimer />
      </div>
    </main>
  );
}
