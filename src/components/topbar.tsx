import Link from "next/link";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { TopNav } from "@/components/nav";
import { Network, WalletAvatar } from "@/components/ui";
import { networkName } from "@/lib/seal";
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
    <Link href="/me" className="flex min-h-11 items-center gap-2 rounded-full bg-raised pr-5 pl-4 text-[15px] font-semibold transition-colors hover:bg-[#262626]">
      <Icon name="you" size={18} />
      Sign in
    </Link>
  );
  // The mark, and beside it the Solana network each week is sealed on, when that is not mainnet.
  const home = (
    <div className="flex items-center gap-4">
      <Link href="/app" aria-label="circe, this week" className="flex min-h-11 items-center">
        <Logo />
      </Link>
      <Network name={networkName()} />
    </div>
  );
  return (
    <>
      <header className="shell working flex h-16 items-center justify-between lg:hidden">
        {home}
        {account}
      </header>
      <header className="sticky top-0 z-20 hidden border-b border-line bg-night lg:block">
        {/* Three columns, the outer two equal, so the four icons sit in the middle of the bar whatever the name's length. */}
        <div className="shell working grid h-16 grid-cols-[1fr_auto_1fr] items-stretch">
          <div className="flex items-center">{home}</div>
          <TopNav />
          <div className="flex items-center justify-end">{account}</div>
        </div>
      </header>
    </>
  );
}
