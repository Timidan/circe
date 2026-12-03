import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import { weekMoves } from "@/lib/rounds";
import { SLOTS, change, squadScore } from "@/lib/scoring";
import { ordinal } from "@/lib/time";
import { squadResult } from "@/lib/views";

// The share card, drawn like the results screen so it is recognisable in a group chat: the points, the place, the
// week as one violet line, and the five with how each moved.
export const alt = "A longball week: points, place, and how the five picks moved";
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

const CW = 560;
const CH = 300;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const result = await squadResult((await params).id);
  const options = { ...size, fonts: await fonts };
  if (!result) {
    return new ImageResponse(
      <div style={{ display: "flex", width: "100%", height: "100%", background: BRAND.night, color: BRAND.chalk, fontFamily: "Geist", fontSize: 72, fontWeight: 600, alignItems: "center", justifyContent: "center" }}>
        longball
      </div>,
      options,
    );
  }
  const { round, squad, points, assets, place, of } = result;
  const scored = squadScore(squad, points);
  const final = round.status === "final";
  const picks = SLOTS.filter((s) => squad.picks[s]).map((s) => {
    const a = assets.find((x) => x.slot === s && x.key === squad.picks[s]);
    const moved = a ? change(a.price_lock, final ? a.price_final : (a.price_now ?? a.price_lock)) : null;
    return { slot: s, key: a?.key ?? "", lock: a?.price_lock ?? null, captain: scored.captain === s, times: scored.parts[s].times, image: a?.image ?? null, symbol: a?.symbol ?? "", moved: moved == null ? null : moved * 100 };
  });
  const moves = picks.flatMap((p) => (p.moved == null ? [] : [p.moved]));
  const average = moves.length ? moves.reduce((s, m) => s + m, 0) / moves.length : null;

  const series = weekMoves(round, new Map(picks.filter((p) => p.lock).map((p) => [p.key, p.lock!])));
  const ys = [0, ...series.map((p) => p.y)];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = (hi - lo || 1) * 0.12;
  const yOf = (v: number) => CH - ((v - lo + pad) / (hi - lo + 2 * pad)) * CH;
  const line = series.map((p, i) => `${i ? "L" : "M"}${(p.x * CW).toFixed(1)} ${yOf(p.y).toFixed(1)}`).join("");
  const pct = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}%`;

  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", padding: "52px 60px", fontFamily: "Geist", color: BRAND.chalk, backgroundColor: BRAND.night }}>
      <div style={{ display: "flex", flexDirection: "column", width: 500, justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <svg width="44" height="44" viewBox="0.5 3.5 64 64">
            <path d="M7 53Q25-9 51 39" fill="none" stroke={BRAND.chalk} strokeWidth="5" strokeLinecap="round" />
            <circle cx="53" cy="45" r="7.5" fill={BRAND.accent} />
          </svg>
          <span style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1.4 }}>longball</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 28, color: BRAND.soft }}>
            Week {round.id}, {final ? "final" : "live"} · {squad.nickname} · {ordinal(place)} of {of}
          </span>
          <span style={{ display: "flex", alignItems: "baseline", marginTop: 6 }}>
            <span style={{ fontSize: 150, fontWeight: 400, letterSpacing: -6, lineHeight: 1 }}>{scored.total.toFixed(1)}</span>
            <span style={{ fontSize: 48, fontWeight: 400, marginLeft: 16 }}>points</span>
          </span>
          {average != null && (
            <span style={{ fontSize: 28, marginTop: 10, color: average >= 0 ? BRAND.up : BRAND.down }}>
              {pct(average)} <span style={{ color: BRAND.soft, marginLeft: 10 }}>average move {final ? "that week" : "this week"}</span>
            </span>
          )}
        </div>
        <span style={{ fontSize: 24, color: BRAND.soft }}>Pick five from coins, stocks and gold. Free, every week.</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", width: CW, marginLeft: 20, justifyContent: "space-between" }}>
        <svg width={CW} height={CH} viewBox={`0 0 ${CW} ${CH}`}>
          <path d={`M0 ${yOf(0).toFixed(1)}H${CW}`} stroke={BRAND.line} strokeWidth="3" strokeDasharray="4 10" />
          {line && <path d={line} fill="none" stroke={BRAND.accent} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />}
        </svg>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {picks.map((p) => (
            <div key={p.slot} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 104 }}>
              {p.image ? (
                <img src={p.image} width={56} height={56} alt="" style={{ borderRadius: 999, border: p.captain ? `4px solid ${BRAND.accent}` : "none", background: BRAND.pitch }} />
              ) : (
                <span style={{ width: 56, height: 56, borderRadius: 999, background: BRAND.pitch }} />
              )}
              <span style={{ fontSize: 22, fontWeight: 600, marginTop: 8 }}>
                ${p.symbol}
                {p.captain ? ` ×${p.times}` : ""}
              </span>
              {p.moved != null && (
                <span style={{ fontSize: 20, fontWeight: 600, marginTop: 6, padding: "4px 10px", borderRadius: 8, background: p.moved >= 0 ? BRAND.up : BRAND.down, color: BRAND.night }}>
                  {pct(p.moved)}
                </span>
              )}
            </div>
          ))}
        </div>
        <span style={{ display: "flex", justifyContent: "flex-end", fontSize: 18, color: BRAND.soft }}>Sealed on Solana. Data by Coingecko API.</span>
      </div>
    </div>,
    options,
  );
}
