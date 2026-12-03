import { Nav } from "@/components/nav";
import { Ticker } from "@/components/ticker";
import { TopBar } from "@/components/topbar";

/** The app around every page you use: the price ticker, the top bar on desktop, and the tab bar on phones. */
export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Ticker />
      <TopBar />
      <div className="relative mx-auto w-full max-w-5xl px-4 pb-28 lg:max-w-[1200px] lg:px-8 lg:pt-8 lg:pb-20">{children}</div>
      <Nav />
    </>
  );
}
