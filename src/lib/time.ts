const s = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "4 days 3 hours left", or "closed" once the moment has passed. */
export function timeLeft(until: number, from = Math.floor(Date.now() / 1000)): string {
  const left = until - from;
  if (left <= 0) return "closed";
  const d = Math.floor(left / 86_400);
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  if (d) return `${s(d, "day")} ${s(h, "hour")} left`;
  if (h) return `${s(h, "hour")} ${m} min left`;
  return `${Math.max(1, m)} min left`;
}

/** Price change as "+12.2%" or "−3.4%", with a real minus sign so it never relies on colour. */
export const percent = (n: number | null | undefined) => (n == null ? "" : `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`);

/** A price as market screens write it: $58,683, $72.19, $0.002412. */
export function usd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (n <= 0) return "$0";
  // Four significant figures, written out in full: memecoins trade far below a cent.
  return `$${n.toFixed(Math.min(12, 3 - Math.floor(Math.log10(n))))}`;
}

/** The start and end of a long hash: 6aadb276…5f63. */
export const short = (hash: string, head = 6, tail = 4) => (hash.length > head + tail + 1 ? `${hash.slice(0, head)}…${hash.slice(-tail)}` : hash);

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`;
