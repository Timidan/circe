import Link from "next/link";
import { connection } from "next/server";
import { CodeForm, CodeMaker } from "@/components/forms";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { Reminders } from "@/components/reminders";
import { Section, WalletAvatar } from "@/components/ui";
import { CopyAddress, WalletConnect } from "@/components/wallet";
import { chipsLeft, openRoundId, squadOf, streak } from "@/lib/rounds";
import { pushKey } from "@/lib/push";
import { explorerUrl } from "@/lib/seal";
import { currentPlayer } from "@/lib/session";
import { short } from "@/lib/time";
import { seasonSoFar } from "@/lib/views";

export default async function Me() {
  await connection();
  const player = await currentPlayer();
  const chips = player ? chipsLeft(player.id, openRoundId()) : null;
  const run = player ? streak(player.id) : 0;
  // A chip is only spent at the deadline, so one played this week still counts as left. Say it is in use instead.
  const thisWeek = player ? squadOf(openRoundId(), player.id)?.chip : null;
  const chipState = (c: "triple" | "shield") => (thisWeek === c ? "Played this week" : chips?.[c] ? "1 left" : "Played");
  const season = player ? await seasonSoFar(player.id) : null;
  return (
    <main className="mx-auto max-w-md">
      <header className="py-4">
        <Link href="/" aria-label="longball home">
          <Logo />
        </Link>
      </header>
      {player && chips ? (
        <>
          <Section className="mt-0">
            <div className="flex items-center gap-3">
              {player.wallet && <WalletAvatar address={player.wallet} size={44} />}
              <h1 className="display text-[44px]">{player.nickname}</h1>
            </div>
          </Section>
          <Section delay={0.1}>
            <ul className="card px-4">
              <li className="flex min-h-16 items-center justify-between">
                <span className="text-[16px]">Weeks in a row</span>
                <span className="display num text-[34px] text-volt">{run}</span>
              </li>
              <li className="flex min-h-14 items-center justify-between border-t border-line">
                <span className="text-[16px]">Triple captain this season</span>
                <span className="text-[15px] font-bold">{chipState("triple")}</span>
              </li>
              <li className="flex min-h-14 items-center justify-between border-t border-line">
                <span className="text-[16px]">Shield this season</span>
                <span className="text-[15px] font-bold">{chipState("shield")}</span>
              </li>
            </ul>
          </Section>

          {season && (
            <Section delay={0.12}>
              <h2 className="text-[22px] font-semibold">Season {season.season} so far</h2>
              <ul className="card mt-2 px-4">
                <li className="flex min-h-14 items-center justify-between">
                  <span className="text-[16px]">Weeks played</span>
                  <span className="num text-[15px] font-semibold">
                    {season.played} of {season.started}
                    <span className="font-normal text-soft"> · season is {season.of} weeks</span>
                  </span>
                </li>
                <li className="flex min-h-14 items-center justify-between border-t border-line">
                  <span className="text-[16px]">Points</span>
                  <span className="num text-[15px] font-semibold">{season.total.toFixed(1)}</span>
                </li>
                {season.best && (
                  <li className="flex min-h-14 items-center justify-between border-t border-line">
                    <span className="text-[16px]">Best week</span>
                    <span className="num text-[15px] font-semibold">
                      Week {season.best.week}, {season.best.total.toFixed(1)}
                    </span>
                  </li>
                )}
                {season.captain && (
                  <li className="flex min-h-14 items-center justify-between gap-3 border-t border-line">
                    <span className="shrink-0 text-[16px]">Best captain</span>
                    <span className="min-w-0 truncate text-right text-[15px] font-semibold">
                      <span className="mono">${season.captain.symbol}</span>, {+season.captain.points.toFixed(1)} in week {season.captain.week}
                    </span>
                  </li>
                )}
              </ul>
            </Section>
          )}

          <Section delay={0.13}>
            <div className="card p-4">
              <h2 className="flex items-center gap-2 text-[18px] font-bold">
                <Icon name="clock" size={22} className="text-volt" />
                Reminders
              </h2>
              <Reminders publicKey={pushKey} />
            </div>
          </Section>

          <Section delay={0.16}>
            <div className="card p-4">
              <h2 className="flex items-center gap-2 text-[18px] font-bold">
                <Icon name="wallet" size={22} className="text-volt" />
                Wallet
              </h2>
              {player.wallet ? (
                <>
                  <div className="mt-3 flex items-center gap-3 rounded-[14px] border border-line bg-night px-3 py-2">
                    <WalletAvatar address={player.wallet} size={32} />
                    <span className="mono min-w-0 flex-1 truncate text-[15px] font-semibold" title={player.wallet}>
                      {short(player.wallet, 6, 6)}
                    </span>
                    <CopyAddress address={player.wallet} />
                  </div>
                  <p className="mt-2 flex items-center justify-between text-[14px] text-soft">
                    <span>Connect it on any phone to sign in.</span>
                    <a href={explorerUrl(player.wallet, "address")} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1 font-semibold text-volt">
                      Explorer
                      <Icon name="external" size={16} />
                    </a>
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 mb-3 text-[14px] text-soft">Link a Solana wallet and it becomes your login on any phone. Linking signs one message: free, no transaction. Other players see that a wallet is linked, never its address.</p>
                  <WalletConnect label="Link a wallet" />
                </>
              )}
            </div>
          </Section>

          <Section delay={0.22}>
            <div className="card p-4">
              <h2 className="text-[18px] font-bold">Move to another phone</h2>
              <p className="mt-1 mb-3 text-[14px] text-soft">No wallet? Make a code here and enter it on the other phone.</p>
              <CodeMaker />
            </div>
          </Section>
        </>
      ) : (
        <>
          <Section className="mt-0">
            <h1 className="display text-[44px]">Already playing?</h1>
            <p className="mt-1 text-[15px] text-soft">Sign in with the wallet you linked, or with a code from your other phone.</p>
          </Section>
          <Section delay={0.1}>
            <div className="card p-4">
              <WalletConnect label="Sign in with your wallet" />
            </div>
          </Section>
          <Section delay={0.16}>
            <div className="card p-4">
              <CodeForm />
            </div>
          </Section>
          <Link href="/pick" className="mt-6 flex min-h-11 items-center text-[15px] font-semibold text-volt">
            New here? Pick your five
          </Link>
        </>
      )}
    </main>
  );
}
