import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { EntranceOnce } from "@/components/entrance";
import { SolanaDefs } from "@/components/ui";
import { SITE } from "@/lib/brand";
import "./globals.css";

// Two lean faces. Geist for reading, titles and scores; Geist Mono for prices, tickers and hashes.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  openGraph: { siteName: "circe", type: "website" },
  title: "circe: a fantasy league for the markets",
  description:
    "Pick five from coins, stocks and gold, captain one, and beat your friends every week. Free, with no money in or out.",
};
export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };

// The landing page (src/app/page.tsx) and the app (src/app/(app)) share only this: fonts, colours and the Solana gradient.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The script adds a class to <html> before React starts, so React is told not to mind the difference.
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Motion only where it can be seen: entrances, counts and drawn lines play only if the page opens in front. */}
        <script dangerouslySetInnerHTML={{ __html: 'if(document.visibilityState==="visible")document.documentElement.classList.add("on")' }} />
      </head>
      <body className="min-h-dvh antialiased">
        <SolanaDefs />
        <EntranceOnce />
        {children}
      </body>
    </html>
  );
}
