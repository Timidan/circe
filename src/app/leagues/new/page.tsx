import Link from "next/link";
import { connection } from "next/server";
import { LeagueForm } from "@/components/forms";
import { Logo } from "@/components/logo";
import { button } from "@/components/ui";
import { currentPlayer } from "@/lib/session";

export default async function NewLeague() {
  await connection();
  const player = await currentPlayer();
  return (
    <main className="mx-auto max-w-md">
      <header className="py-4">
        <Link href="/" aria-label="longball home">
          <Logo />
        </Link>
      </header>
      <h1 className="display text-[44px]">Start a league</h1>
      <p className="mt-1 mb-5 text-[15px] text-soft">Everyone plays the same weekly five. The league only changes how it is scored.</p>
      {player ? (
        <div className="card rise p-4">
          <LeagueForm />
        </div>
      ) : (
        <Link href="/pick" className={button.primary}>
          Pick your five first
        </Link>
      )}
    </main>
  );
}
