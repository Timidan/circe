import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Countdown } from "@/components/countdown";
import { Result } from "@/components/result";
import { Attribution, Panel, Section, button } from "@/components/ui";
import { now } from "@/lib/db";
import { getRound, openRoundId } from "@/lib/rounds";
import { ordinal } from "@/lib/time";
import { squadResult } from "@/lib/views";

// A squad's week, for anyone a player shares it with. Only after the deadline: before it, the picks are private.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = await squadResult((await params).id);
  if (!r) return { title: "circe" };
  const title = `${r.squad.nickname} ${r.round.status === "final" ? "finished" : "is"} ${ordinal(r.place)} of ${r.of} in week ${r.round.id} on circe`;
  return { title, description: "Pick five from coins, stocks and gold, captain one, and see who called the week best. Free, every week.", openGraph: { title, siteName: "circe", type: "website" } };
}

export default async function SharedWeek({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const r = await squadResult((await params).id);
  if (!r) notFound();
  // The week taking picks now. Read only: the home page and the engine create it.
  const open = getRound(openRoundId());
  return (
    <main className="mx-auto max-w-md lg:max-w-none">
      <h1 className="sr-only">
        {r.squad.nickname}&apos;s week {r.round.id}
      </h1>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
        <Section className="lg:mt-0">
          <Result
            {...r}
            who={r.squad.nickname}
            under={
              // On a phone the invitation sits right under the friend's score, not below all five picks.
              <div className="mt-5 lg:hidden">
                <Link href="/pick" className={button.primary}>
                  Pick your five
                </Link>
                <p className="mt-2 text-[14px] text-soft">
                  Free weekly game
                  {open?.status === "open" && (
                    <>
                      {" "}
                      · week {open.id} picks close in <Countdown until={open.starts_at} from={now()} className="text-chalk" />
                    </>
                  )}
                </p>
              </div>
            }
          />
        </Section>
        {/* On a wide screen: short, so it stays beside the week while the five scroll past. */}
        <Panel title="Your turn" delay={0.2} className="hidden lg:sticky lg:top-24 lg:block">
          <p className="text-[15px] text-soft">Five picks, one captain. Free.</p>
          {open?.status === "open" && (
            <>
              <p className="mt-5 text-[15px] text-soft">Week {open.id} picks close in</p>
              <Countdown until={open.starts_at} from={now()} className="display block text-[40px]" />
            </>
          )}
          <Link href="/pick" className={`mt-5 ${button.primary}`}>
            Pick your five
          </Link>
        </Panel>
      </div>
      <footer className="mt-10 text-[13px] text-soft">A game, not advice. <Attribution />.</footer>
    </main>
  );
}
