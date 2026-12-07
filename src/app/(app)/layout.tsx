import { Nav } from "@/components/nav";
import { Ticker } from "@/components/ticker";
import { TokenPanel } from "@/components/token-panel";
import { TopBar } from "@/components/topbar";

/** The app around every page you use: the price ticker, the top bar on desktop, and the tab bar on phones. */
export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Ticker />
      <TopBar />
      <div className="shell working relative pb-28 lg:pt-8 lg:pb-20">
        {/* Any asset on any page opens in one shared panel. */}
        <TokenPanel>{children}</TokenPanel>
      </div>
      <Nav />
    </>
  );
}
