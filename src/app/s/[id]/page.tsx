import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/logo";
import { Result } from "@/components/result";
import { Section, button } from "@/components/ui";
import { ATTRIBUTION } from "@/lib/coingecko";
import { ordinal } from "@/lib/time";
import { squadResult } from "@/lib/views";

// A squad's week, for anyone a player shares it with. Only after the deadline: before it, the picks are private.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = await squadResult((await params).id);
  if (!r) return { title: "longball" };
  const title = `${r.squad.nickname} ${r.round.status === "final" ? "finished" : "is"} ${ordinal(r.place)} of ${r.of} in week ${r.round.id} on longball`;
  return { title, description: "Pick five from coins, stocks and gold, captain one, and see who called the week best. Free, every week.", openGraph: { title } };
}

export default async function SharedWeek({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const r = await squadResult((await params).id);
  if (!r) notFound();
  return (
    <main className="mx-auto max-w-md">
      <header className="py-4">
        <Link href="/" aria-label="longball home">
          <Logo />
        </Link>
      </header>
      <Section className="mt-0">
        <Result {...r} who={r.squad.nickname} />
      </Section>
      <Section delay={0.2}>
        <h1 className="display text-[36px]">Think you can call the week better?</h1>
        <p className="mt-2 text-[16px] text-soft">Pick five: a coin, a Solana token, a new token, a stock and gold or a fund. Captain one. Free, with no money in or out.</p>
        <Link href="/pick" className={`mt-4 ${button.primary}`}>
          Pick your five
        </Link>
      </Section>
      <footer className="mt-10 text-[13px] text-soft">A game, not advice. {ATTRIBUTION}.</footer>
    </main>
  );
}
