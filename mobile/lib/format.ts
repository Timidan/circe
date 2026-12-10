// Numbers and times as the web app writes them (src/lib/time.ts there), so the two never disagree.

/** A price as market screens write it: $58,683, $72.19, $0.002412. */
export function usd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return ''
  if (n >= 1000) return `$${group(Math.round(n))}`
  if (n >= 1) return `$${n.toFixed(2)}`
  if (n <= 0) return '$0'
  // Four significant figures, written out in full: memecoins trade far below a cent.
  return `$${n.toFixed(Math.min(12, 3 - Math.floor(Math.log10(n))))}`
}

// Hermes ships without full Intl in some builds, so thousands are grouped by hand.
const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** A move as "+12.20%" or "−3.40%", with a real minus sign so it never relies on colour. */
/** A large dollar amount in a few characters: $1.02T, $184.1B, $14.2M, $812K. */
export const money = (n: number) =>
  n >= 1e12
    ? `$${(n / 1e12).toFixed(2)}T`
    : n >= 1e9
      ? `$${(n / 1e9).toFixed(1)}B`
      : n >= 1e6
        ? `$${(n / 1e6).toFixed(1)}M`
        : `$${Math.round(n / 1e3)}K`

export const move = (n: number) => `${n < -0.005 ? '−' : '+'}${Math.abs(n).toFixed(2)}%`

/** The start and end of a long hash: 6aadb276…5f63. */
export const short = (hash: string, head = 6, tail = 4) =>
  hash.length > head + tail + 1 ? `${hash.slice(0, head)}…${hash.slice(-tail)}` : hash

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export const ordinal = (n: number) =>
  `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`

const two = (n: number) => String(n).padStart(2, '0')

/** Time left as a clock: "5d 22:14:03", "22:14:03" inside the last day, "0:00:00" once passed. */
export function clock(seconds: number): string {
  const left = Math.max(0, Math.floor(seconds))
  const d = Math.floor(left / 86_400)
  const h = Math.floor((left % 86_400) / 3600)
  const rest = `${two(Math.floor((left % 3600) / 60))}:${two(left % 60)}`
  return d ? `${d}d ${two(h)}:${rest}` : `${h}:${rest}`
}

/**
 * What a list pays, first place and last: 10 down to 1 for ten assets or more; a shorter list pays a narrower range
 * around 5.5, one point a place (the server's `pointsRange`).
 */
export function pointsRange(size: number): { first: number; last: number } {
  if (size >= 10) return { first: 10, last: 1 }
  const half = Math.max(0, size - 1) / 2
  return { first: 5.5 + half, last: 5.5 - half }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** A moment in the phone's own time: "13 Dec · 18:00". */
export function when(seconds: number): string {
  const d = new Date(seconds * 1000)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** The day of the week a moment falls on, in the phone's own time: "Sun". */
export const weekday = (seconds: number) => DAYS[new Date(seconds * 1000).getDay()]
