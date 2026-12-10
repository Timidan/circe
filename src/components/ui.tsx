import Link from "next/link";
import Image, { getImageProps } from "next/image";
import { useId, type CSSProperties, type ReactNode } from "react";
import { ATTRIBUTION, ATTRIBUTION_URL } from "@/lib/brand";

// Small shared pieces, so every page uses the same surfaces, buttons, coins, changes and charts.

// Coingecko's logos are 250 pixels square. Resized by the server to the size drawn, a week's lists cost about a
// tenth of the data. Other hosts are not on the image list in next.config.ts, so their logos load as they are.
const GECKO = "https://coin-images.coingecko.com/";

/** A logo's address at `size` pixels (and twice that for sharp screens), for places that cannot use <Image>. */
export const logo = (src: string, size: number) => (src.startsWith(GECKO) ? getImageProps({ src, alt: "", width: size, height: size }).props.src : src);

// Pill buttons, as market apps draw them: the one next step is white, everything else is a dark pill.
/** Every page's title: the same size on every page, so moving between tabs never jumps. */
export const title = "display text-[40px] lg:text-[56px]";

// The three kinds, by weight: `primary` is the one next step on a screen, `secondary` any other action, `link` a way
// somewhere else said in words. Inside a panel or on a phone, buttons fill the width; in a wide main column they
// size to their words (add `lg:w-auto lg:min-w-60`).
export const button = {
  primary: "flex h-14 w-full items-center justify-center rounded-full bg-chalk px-8 text-[17px] font-semibold text-ink transition-[scale,background-color] active:scale-[0.96] disabled:bg-raised disabled:text-soft",
  secondary: "flex h-12 items-center justify-center rounded-full bg-raised px-5 text-[16px] font-semibold text-chalk transition-[scale,background-color] hover:bg-[#262626] active:scale-[0.96]",
  link: "inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-volt transition-opacity hover:opacity-80",
};

/**
 * A window: a flat box one step lighter than the page, with an optional title and one action on the right. Side
 * rails are a stack of these; main columns stay unboxed. Rows inside reach the box's edges with `-mx-5 px-5`.
 */
export function Panel({ title, action, children, className = "", delay = 0 }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; delay?: number }) {
  return (
    <section className={`rise card p-5 ${className}`} style={{ "--d": `${delay}s` } as CSSProperties}>
      {(title || action) && (
        <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
          {title && <h2 className="text-[18px] font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A price move as a filled pill, green up and red down, the way market apps show a change beside a chart. */
export function MovePill({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value == null) return <span className={`mono rounded-[8px] bg-raised px-2 py-1.5 text-[14px] font-semibold text-soft ${className}`}>no price</span>;
  const dir = value > 0.005 ? "up" : value < -0.005 ? "down" : "flat";
  const tone = dir === "up" ? "bg-up text-ink" : dir === "down" ? "bg-down text-ink" : "bg-raised text-chalk";
  return (
    <span className={`mono min-w-[78px] rounded-[8px] px-2 py-1.5 text-center text-[14px] font-semibold ${tone} ${className}`} aria-label={`${dir} ${Math.abs(value).toFixed(2)}%`}>
      {dir === "down" ? "−" : "+"}
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

/**
 * The gradient every Solana mark paints with, defined once per page in the layout. Each mark used to carry its own copy
 * with the same id, and a copy inside a hidden element (the desktop bar on a phone) left every later mark black.
 */
export function SolanaDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        <linearGradient id="sol-g" x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--color-sol-a)" />
          <stop offset="1" stopColor="var(--color-sol-b)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Solana's mark: three slanted bars in its own gradient. */
export function SolanaMark({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {/* The bars span x 2.6–22.1 and y 4–19.2; shifted so they sit in the middle of the square. */}
      <g fill="url(#sol-g)" transform="translate(-.35 .4)">
        <path d="M6.2 15.6a.7.7 0 0 1 .5-.2h15c.3 0 .5.4.3.6l-3 3a.7.7 0 0 1-.5.2h-15c-.3 0-.5-.4-.3-.6l3-3Z" />
        <path d="M6.2 4.2a.7.7 0 0 1 .5-.2h15c.3 0 .5.4.3.6l-3 3a.7.7 0 0 1-.5.2h-15c-.3 0-.5-.4-.3-.6l3-3Z" />
        <path d="M18.5 9.9a.7.7 0 0 0-.5-.2H3c-.3 0-.5.4-.3.6l3 3c.1.1.3.2.5.2h15c.3 0 .5-.4.3-.6l-3-3Z" />
      </g>
    </svg>
  );
}

/** Which Solana network the weekly seals are written to, said once in the header. Nothing on mainnet. */
export function Network({ name }: { name: string | null }) {
  if (!name) return null;
  return (
    <span className="flex items-center gap-1.5 text-[13px] text-soft" title={`Each week is sealed on Solana ${name.toLowerCase()}`}>
      <SolanaMark size={13} />
      {name}
    </span>
  );
}

/** A coin, stock or fund logo from Coingecko, or its initials. Tokens that live on Solana carry Solana's mark. */
export function Coin({ src, name, size = 32, ring, solana }: { src?: string | null; name: string; size?: number; ring?: "captain" | "vice"; solana?: boolean }) {
  // The captain's ring is drawn in Solana's own gradient (see `.captain-ring`), the backup's in white.
  const border = ring === "captain" ? "captain-ring" : ring === "vice" ? "ring-2 ring-chalk/70" : "ring-1 ring-white/10";
  const style = { width: size, height: size } as CSSProperties;
  const face = src ? (
    src.startsWith(GECKO) ? (
      <Image src={src} alt="" width={size} height={size} style={style} className={`block shrink-0 rounded-full bg-raised object-cover ${border}`} />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element -- a logo from a host the image optimiser does not serve
      <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" style={style} className={`block shrink-0 rounded-full bg-raised object-cover ${border}`} />
    )
  ) : (
    <span style={style} className={`flex shrink-0 items-center justify-center rounded-full bg-raised text-[12px] font-black ${border}`}>
      {name.slice(0, 2)}
    </span>
  );
  if (!solana) return face;
  const badge = Math.max(12, Math.round(size * 0.42));
  return (
    <span className="relative flex shrink-0">
      {face}
      <span className="absolute -right-0.5 -bottom-0.5 flex items-center justify-center rounded-full bg-night ring-1 ring-line" style={{ width: badge, height: badge }}>
        <SolanaMark size={badge - 4} />
      </span>
    </span>
  );
}

/** A wallet's avatar: two colours and an angle drawn from the address, so the same wallet always looks the same. */
export function WalletAvatar({ address, size = 28 }: { address: string; size?: number }) {
  let h = 0;
  for (const ch of address) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = h % 360;
  const b = (a + 60 + ((h >>> 9) % 120)) % 360;
  const angle = (h >>> 17) % 360;
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full ring-1 ring-line"
      style={{ width: size, height: size, background: `linear-gradient(${angle}deg, oklch(0.72 0.17 ${a}), oklch(0.55 0.2 ${b}))` }}
    />
  );
}

/** Beside a name: Solana's mark when the player has linked a wallet. Other players see that it is linked, never the address. */
export function WalletMark({ linked }: { linked?: boolean | string | null }) {
  if (!linked) return null;
  return (
    <span title="Wallet linked" className="ml-1.5 inline-flex align-middle">
      <SolanaMark size={13} />
      <span className="sr-only">, wallet linked</span>
    </span>
  );
}

/** A section of a page, arriving a beat after the one before it. */
export function Section({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <section className={`rise mt-4 ${className}`} style={{ "--d": `${delay}s` } as CSSProperties}>
      {children}
    </section>
  );
}

/** Coingecko's credit, linked as its attribution guide asks. It sits under the data it covers. */
export function Attribution() {
  return (
    <a href={ATTRIBUTION_URL} target="_blank" rel="noreferrer" className="underline decoration-edge underline-offset-2 transition-colors hover:text-chalk">
      {ATTRIBUTION}
    </a>
  );
}

/** The line under every page that shows data: the points and lists are our own working, the prices are Coingecko's. */
export function Disclaimer() {
  return (
    <>
      A game, not advice. Points and lists are worked out by circe. <Attribution />.{" "}
      <Link href="/terms" className="underline underline-offset-2 hover:text-chalk">
        Terms
      </Link>{" "}
      ·{" "}
      <Link href="/privacy" className="underline underline-offset-2 hover:text-chalk">
        Privacy
      </Link>
    </>
  );
}

/** A percentage change as market screens show it: a triangle and the number, green up, red down, grey flat. */
export function Change({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value == null) return <span className={`text-soft ${className}`}>no price</span>;
  const dir = value > 0.005 ? "up" : value < -0.005 ? "down" : "flat";
  const tone = dir === "up" ? "text-up" : dir === "down" ? "text-down" : "text-soft";
  return (
    <span className={`mono font-semibold whitespace-nowrap ${tone} ${className}`} aria-label={`${dir === "flat" ? "flat" : dir} ${Math.abs(value).toFixed(2)}%`}>
      {dir === "up" ? "▲" : dir === "down" ? "▼" : "▬"}
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

/** A small price chart. Green if it ended higher than it started, red if lower. It draws itself once, left to right. */
export function Spark({ values, width = 64, height = 24, className = "", stretch }: { values: number[] | null | undefined; width?: number; height?: number; className?: string; /** Fill the width of its box, at this height. */ stretch?: boolean }) {
  // Each chart needs its own gradient id: the same asset can be drawn twice on a page, once inside a hidden tab.
  const id = useId();
  if (!values || values.length < 2) return <span style={{ width: stretch ? "100%" : width, height }} className={`inline-block ${className}`} />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - 2 - ((v - lo) / span) * (height - 4)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const up = values.at(-1)! >= values[0];
  const color = up ? "var(--color-up)" : "var(--color-down)";
  return (
    <svg width={stretch ? "100%" : width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio={stretch ? "none" : undefined} aria-hidden="true" className={`shrink-0 overflow-visible ${className}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${width} ${height}L0 ${height}Z`} fill={`url(#${id})`} />
      <path d={line} pathLength={1} className="arc-draw" style={{ "--t": "0.9s", "--d": "0.2s" } as CSSProperties} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A total that counts up while the picks land. */
export function Count({ value, delay = 0, duration = 1.4, className = "" }: { value: number; delay?: number; duration?: number; className?: string }) {
  const whole = Math.trunc(value);
  const tenth = Math.round(Math.abs(value - whole) * 10);
  return (
    <span className={className}>
      <span aria-hidden="true" className="num">
        <span className="count" style={{ "--whole": whole, "--d": `${delay}s`, "--t": `${duration}s` } as CSSProperties} />.{tenth}
      </span>
      <span className="sr-only">{value.toFixed(1)}</span>
    </span>
  );
}
