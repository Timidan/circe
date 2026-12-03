import Link from "next/link";
import { connection } from "next/server";
import { JoinForm } from "@/components/forms";
import { Logo } from "@/components/logo";
import { Section, button } from "@/components/ui";
import { leaguesOf } from "@/lib/leagues";
import { ensureRound, openRoundId } from "@/lib/rounds";
import { currentPlayer } from "@/lib/session";
import { latestRound, leagueStanding } from "@/lib/views";

const FORMAT = { classic: "Classic", h2h: "Head to head", survivor: "Survivor" } as const;

export default async function Leagues() {
  await connection();
  const player = await currentPlayer();
  const round = latestRound(ensureRound(openRoundId()));
  const leagues = player ? leaguesOf(player.id) : [];
  return (
    <main className="mx-auto max-w-md">
      <header className="py-4">
        <Link href="/" aria-label="longball home">
          <Logo />
        </Link>
      </header>
      <Section className="mt-0">
        <h1 className="display text-[44px]">Leagues</h1>
        <p className="mt-1 text-[15px] text-soft">Same five every week, scored against your friends.</p>
      </Section>

      {player ? (
        <>
          {leagues.length > 0 && (
            <Section delay={0.1}>
              <ul>
                {leagues.map((l) => (
                  <li key={l.id}>
                    <Link href={`/l/${l.code}`} className="lift -mx-4 flex min-h-16 items-center justify-between gap-3 border-t border-line px-4 py-2">
                      <span className="min-w-0">
                        <span className="block truncate text-[17px] font-semibold">{l.name}</span>
                        <span className="block text-[13px] text-soft">{FORMAT[l.rules.format]}</span>
                      </span>
                      <span className="num shrink-0 text-[15px] font-semibold">{leagueStanding(l, round, player.id)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section delay={0.18}>
            <Link href="/leagues/new" className={button.primary}>
              Start a league
            </Link>
          </Section>
          <Section delay={0.24}>
            <div className="card p-4">
              <JoinForm />
            </div>
          </Section>
        </>
      ) : (
        <Section delay={0.1}>
          <Link href="/pick" className={button.primary}>
            Pick your five first
          </Link>
        </Section>
      )}
    </main>
  );
}
