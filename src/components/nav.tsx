"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icons";

// The tab bar of a market app: four icons on black. Where you are is said by shape and colour: the icon you are on
// is filled and white, the others are outlines in grey. Each tab still has its name for screen readers and on hover.
const TABS: { href: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { href: "/app", label: "This week", icon: "week", match: (p) => p === "/app" || p.startsWith("/week") || p.startsWith("/s/") },
  { href: "/pick", label: "Pick", icon: "pick", match: (p) => p.startsWith("/pick") },
  { href: "/leagues", label: "Leagues", icon: "leagues", match: (p) => p.startsWith("/l") },
  { href: "/me", label: "You", icon: "you", match: (p) => p.startsWith("/me") },
];

/** A tab's icon: outline when you are elsewhere, filled when you are there. Both stay in place and cross-fade, so the
 *  change reads as the same icon lighting up. */
function TabIcon({ name, on, size }: { name: IconName; on: boolean; size: number }) {
  const fade = "absolute inset-0 transition-[opacity,scale,filter] duration-300 ease-[cubic-bezier(0.2,0,0,1)]";
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <span className={`${fade} ${on ? "scale-25 opacity-0 blur-[4px]" : "scale-100 opacity-100 blur-0"}`}>
        <Icon name={name} size={size} />
      </span>
      <span className={`${fade} ${on ? "scale-100 opacity-100 blur-0" : "scale-25 opacity-0 blur-[4px]"}`}>
        <Icon name={name} size={size} filled />
      </span>
    </span>
  );
}

/** On a wide screen the same four icons sit along the top bar, the one you are on filled and white over a violet rule.
 *  A place's name shows under its icon when the pointer or the keyboard is on it, and is always there for a screen reader. */
export function TopNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex h-full items-stretch">
      {TABS.map((t) => {
        const on = t.match(path);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-label={t.label}
            aria-current={on ? "page" : undefined}
            className={`group relative flex w-14 items-center justify-center transition-colors duration-150 ${on ? "text-chalk" : "text-[#6f6f6f] hover:text-chalk"}`}
          >
            <TabIcon name={t.icon} on={on} size={24} />
            <span aria-hidden="true" className={`absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-volt transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`} />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2 rounded-[8px] bg-raised px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap text-chalk opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              {t.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-night pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((t) => {
          const on = t.match(path);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-label={t.label}
                title={t.label}
                aria-current={on ? "page" : undefined}
                className={`flex h-16 items-center justify-center transition-colors duration-200 active:scale-[0.96] ${on ? "text-chalk" : "text-[#6f6f6f] hover:text-chalk"}`}
              >
                <TabIcon name={t.icon} on={on} size={26} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
