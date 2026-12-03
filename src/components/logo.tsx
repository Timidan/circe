// The mark is one arc and a ball: the flight of a pass and the shape of a price chart.
export function Mark({ size = 28, dot = "currentColor" }: { size?: number; dot?: string }) {
  return (
    // The drawing spans x 4.5–60.5 and y 15.5–55.5; the view box is shifted so it sits in the middle of its square.
    <svg width={size} height={size} viewBox="0.5 3.5 64 64" aria-hidden="true">
      <path d="M7 53Q25-9 51 39" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <circle cx="53" cy="45" r="7.5" fill={dot} />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark dot="var(--color-volt)" />
      <span className="text-[22px] leading-none font-black tracking-[-0.035em]">longball</span>
    </span>
  );
}
