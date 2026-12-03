import type { ReactNode } from "react";

// longball's own icons: one 24px grid, one 1.75 stroke, round ends, drawn in currentColor so states come from CSS.
// Outline is the resting form; `filled` is the active form, used by the tab bar.

const PATHS = {
  // The brand's arc and ball: this week's game. The arc ends on the ball's rim, heading for its centre, and the pair
  // is centred on the grid.
  week: (f) => (
    <>
      <path d="M3 18.25Q9.5-3.75 17.11 13" />
      <circle cx="18.25" cy="15.5" r="2.75" fill={f ? "currentColor" : "none"} />
    </>
  ),
  // A card with a plus: add your five.
  pick: (f) => (
    <>
      <rect x="4" y="4" width="16" height="16" rx="5" fill={f ? "currentColor" : "none"} />
      <path d="M12 8.5v7M8.5 12h7" stroke={f ? "var(--color-night)" : "currentColor"} />
    </>
  ),
  // A cup: the leagues you play in.
  // The stem runs into a foot that widens to the base, so the cup stands on one piece.
  leagues: (f) => (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0Z" fill={f ? "currentColor" : "none"} />
      <path d="M8 6H5.6A1.6 1.6 0 0 0 4 7.6 3.4 3.4 0 0 0 7.4 11H8M16 6h2.4A1.6 1.6 0 0 1 20 7.6 3.4 3.4 0 0 1 16.6 11H16" />
      <path d="M12 13v3.5" />
      <path d="M8.5 20h7l-1-3.5h-5Z" fill={f ? "currentColor" : "none"} />
    </>
  ),
  you: (f) => (
    <>
      <circle cx="12" cy="8" r="3.5" fill={f ? "currentColor" : "none"} />
      <path d="M5 19.5c1.2-3.6 3.8-5.5 7-5.5s5.8 1.9 7 5.5" fill={f ? "currentColor" : "none"} />
    </>
  ),
  share: () => (
    <>
      <path d="M12 14.5V4M8.2 7.6 12 3.8l3.8 3.8" />
      <path d="M5 12v6.4A1.6 1.6 0 0 0 6.6 20h10.8a1.6 1.6 0 0 0 1.6-1.6V12" />
    </>
  ),
  copy: () => (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <path d="M15.5 8.5V6.1A1.6 1.6 0 0 0 13.9 4.5H6.1A1.6 1.6 0 0 0 4.5 6.1v7.8a1.6 1.6 0 0 0 1.6 1.6h2.4" />
    </>
  ),
  check: () => <path d="M5 12.5 10 17.5 19 7" pathLength={1} />,
  close: () => <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  left: () => <path d="M14.5 6 8.5 12l6 6" />,
  right: () => <path d="M9.5 6l6 6-6 6" />,
  down: () => <path d="M6 9.5l6 6 6-6" />,
  pause: () => <path d="M9 6.5v11M15 6.5v11" />,
  play: () => <path d="M8.5 6v12l9.5-6Z" fill="currentColor" />,
  external: () => (
    <>
      <path d="M14 4.5h5.5V10M19.5 4.5 11 13" />
      <path d="M17 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8.5A1.5 1.5 0 0 1 6 7h4" />
    </>
  ),
  // The shield chip: the worst pick is protected.
  shield: () => (
    <>
      <path d="M12 3.5 19 6v5.6c0 4.2-2.9 7.5-7 8.9-4.1-1.4-7-4.7-7-8.9V6Z" />
      <path d="M9.2 12.2 11.2 14.2 15 10.3" />
    </>
  ),
  // The triple captain chip: three steps up.
  triple: () => <path d="M7 10l5-5 5 5M7 14.5l5-5 5 5M7 19l5-5 5 5" />,
  // A captain's armband with its C.
  armband: () => (
    <>
      <rect x="3.5" y="7.5" width="17" height="9" rx="3" />
      <path d="M13.9 10.2a2.4 2.4 0 1 0 0 3.6" />
    </>
  ),
  // A rosette: sealed and checkable.
  seal: () => (
    <>
      <circle cx="12" cy="9.5" r="5.75" />
      <path d="M9.6 9.6 11.3 11.3 14.6 8" />
      <path d="M8.6 14.3 7.6 20.5l4.4-2 4.4 2-1-6.2" />
    </>
  ),
  // A wallet seen from the front, with its card pocket on the right.
  wallet: () => (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <path d="M20.5 9.5h-4a2.5 2.5 0 0 0 0 5h4" />
      <path d="M16.5 12h.01" />
    </>
  ),
  clock: () => (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  none: () => <circle cx="12" cy="12" r="7.5" strokeDasharray="2.5 3" />,
} satisfies Record<string, (filled?: boolean) => ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, filled, className = "" }: { name: IconName; size?: number; filled?: boolean; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name](filled)}
    </svg>
  );
}
