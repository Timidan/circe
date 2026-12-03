import Link from "next/link";
import { Logo } from "@/components/logo";
import { TopNav } from "@/components/nav";
import { WalletAvatar } from "@/components/ui";
import { currentPlayer } from "@/lib/session";

/**
 * The header of every app page. On a wide screen: the mark, the four places and who you are, pinned to the top. On a
 * phone: the mark and who you are (the four places are the tab bar at the bottom). Pages never draw their own.
 */
export async function TopBar() {
  const player = await currentPlayer();
  const account = player ? (
    <Link href="/me" className="flex min-h-11 items-center gap-2 rounded-full bg-raised pr-4 pl-1.5 text-[15px] font-semibold transition-colors hover:bg-[#262626]">
      {player.wallet ? <WalletAvatar address={player.wallet} size={30} /> : <span className="w-2" />}
      {player.nickname}
    </Link>
  ) : (
    // A wallet is optional, so the header does not lead with one. This opens the page that offers a wallet or a code.
    <Link href="/me" className="flex min-h-11 items-center rounded-full bg-raised px-5 text-[15px] font-semibold transition-colors hover:bg-[#262626]">
      Sign in
    </Link>
  );
  const home = (
    <Link href="/app" aria-label="circe, this week" className="flex min-h-11 items-center">
      <Logo />
    </Link>
  );
  return (
    <>
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 lg:hidden">
        {home}
        {account}
      </header>
      <header className="sticky top-0 z-20 hidden border-b border-line bg-night lg:block">
        <div className="mx-auto flex h-16 max-w-[1200px] items-stretch gap-8 px-8">
          {home}
          <TopNav />
          <div className="ml-auto flex items-center">{account}</div>
        </div>
      </header>
    </>
  );
}
