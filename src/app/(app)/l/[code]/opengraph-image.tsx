import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import { getLeague, members } from "@/lib/leagues";

// The card a league's invite link shows in WhatsApp or on X: who is asking, which league, and what circe is, readable as
// a thumbnail. Chats keep a preview for days, so it names the weekly deadline, not a date that would go stale.
export const alt = "An invite to a circe league: a fantasy league for the markets, free, every week";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fonts = Promise.all(
  [400, 600].map(async (weight) => ({
    name: "Geist",
    data: await readFile(join(process.cwd(), `src/app/fonts/Geist-${weight}.ttf`)),
    weight: weight as 400 | 600,
    style: "normal" as const,
  })),
);

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const league = getLeague((await params).code);
  const roster = league ? members(league.id) : [];
  const owner = roster.find((m) => m.player_id === league?.owner_id)?.nickname;
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "56px 64px", fontFamily: "Geist", color: BRAND.chalk, backgroundColor: BRAND.night }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <svg width="48" height="48" viewBox="0.5 3.5 64 64">
          <path d="M7 53Q25-9 51 39" fill="none" stroke={BRAND.chalk} strokeWidth="5" strokeLinecap="round" />
          <circle cx="53" cy="45" r="7.5" fill={BRAND.accent} />
        </svg>
        <span style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1.6 }}>circe</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {league && <span style={{ fontSize: 36, color: BRAND.soft }}>{owner ? `${owner} invites you to` : "You're invited to"}</span>}
        <span style={{ fontSize: (league?.name.length ?? 0) > 18 ? 76 : 100, fontWeight: 600, letterSpacing: -3.6, lineHeight: 1.05, marginTop: 6 }}>
          {league?.name ?? "A fantasy league for the markets."}
        </span>
        {league && <span style={{ fontSize: 48, color: BRAND.accent, letterSpacing: -1.4, marginTop: 14 }}>A fantasy league for the markets.</span>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 30 }}>
        <span>Pick five from coins, stocks and gold. Captain one. Beat your friends.</span>
        <span style={{ display: "flex", justifyContent: "space-between", color: BRAND.soft, fontSize: 26 }}>
          <span>Free{roster.length ? ` · ${roster.length} ${roster.length === 1 ? "player" : "players"} in` : ""} · Picks close Sundays, 17:00 UTC</span>
          <span>Sealed on Solana</span>
        </span>
      </div>
    </div>,
    { ...size, fonts: await fonts },
  );
}
