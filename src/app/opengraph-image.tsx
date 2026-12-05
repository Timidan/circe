import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";

// The card a link to circe shows in a chat or a feed: the landing page's headline, large enough to read as a thumbnail.
// Drawn once at build time from the fonts and brand colours alone, so it needs no database and no network.
export const alt = "circe: a fantasy league for the markets. Pick five from coins, stocks and gold and beat your friends. Free.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const fonts = await Promise.all(
    [400, 600].map(async (weight) => ({
      name: "Geist",
      data: await readFile(join(process.cwd(), `src/app/fonts/Geist-${weight}.ttf`)),
      weight: weight as 400 | 600,
      style: "normal" as const,
    })),
  );
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "56px 64px", fontFamily: "Geist", color: BRAND.chalk, backgroundColor: BRAND.night }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <svg width="48" height="48" viewBox="0.5 3.5 64 64">
          <path d="M7 53Q25-9 51 39" fill="none" stroke={BRAND.chalk} strokeWidth="5" strokeLinecap="round" />
          <circle cx="53" cy="45" r="7.5" fill={BRAND.accent} />
        </svg>
        <span style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1.6 }}>circe</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 104, letterSpacing: -4.2, lineHeight: 1.06 }}>
        <span>A fantasy league</span>
        <span>for the markets.</span>
        <span style={{ color: BRAND.accent }}>Beat your friends.</span>
      </div>
      <span style={{ fontSize: 32, color: BRAND.soft }}>Coins, stocks and gold. Free. Picks close Sundays, 17:00 UTC.</span>
    </div>,
    { ...size, fonts },
  );
}
