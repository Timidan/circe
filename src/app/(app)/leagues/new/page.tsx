import Link from "next/link";
import { connection } from "next/server";
import { LeagueForm } from "@/components/forms";
import { button, title } from "@/components/ui";
import { currentPlayer } from "@/lib/session";

export default async function NewLeague() {
  await connection();
  const player = await currentPlayer();
  // One form, unboxed, on the page's left edge like every other page; capped so the fields stay a readable width.
  return (
    <main className="mx-auto max-w-md lg:mx-0 lg:max-w-2xl">
      <h1 className={`${title} mt-4 lg:mt-0`}>Start a league</h1>
      <p className="mt-1 mb-6 text-[15px] text-soft lg:mb-8">Same weekly five. Your league sets the scoring.</p>
      {player ? (
        <div className="rise">
          <LeagueForm />
        </div>
      ) : (
        <Link href="/pick" className={`${button.primary} lg:w-fit lg:min-w-60`}>
          Pick your five first
        </Link>
      )}
    </main>
  );
}
