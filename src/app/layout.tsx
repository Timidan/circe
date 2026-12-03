import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { EntranceOnce } from "@/components/entrance";
import { Nav } from "@/components/nav";
import { Ticker } from "@/components/ticker";
import "./globals.css";

// Two lean faces. Geist for reading, titles and scores; Geist Mono for prices, tickers and hashes.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "longball: pick five, beat your friends",
  description:
    "A free weekly game. Pick five from coins, stocks and gold, name a captain, and see who called the week best. No money in or out.",
};
export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh antialiased">
        <EntranceOnce />
        <Ticker />
        <div className="relative mx-auto w-full max-w-5xl px-4 pb-28">{children}</div>
        <Nav />
      </body>
    </html>
  );
}
