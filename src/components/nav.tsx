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

/** On a wide screen the same four places sit along the top bar as words, the one you are on in white over a violet rule. */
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
            aria-current={on ? "page" : undefined}
            className={`relative flex items-center px-4 text-[15px] font-semibold transition-colors duration-150 ${on ? "text-chalk" : "text-soft hover:text-chalk"}`}
          >
            {t.label}
            <span aria-hidden="true" className={`absolute inset-x-4 -bottom-px h-0.5 rounded-full bg-volt transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`} />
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
                {/* Both forms stay in place and cross-fade, so the change reads as the same icon lighting up. */}
                <span className="relative size-[26px]">
                  <span className={`absolute inset-0 transition-[opacity,scale,filter] duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${on ? "scale-25 opacity-0 blur-[4px]" : "scale-100 opacity-100 blur-0"}`}>
                    <Icon name={t.icon} size={26} />
                  </span>
                  <span className={`absolute inset-0 transition-[opacity,scale,filter] duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${on ? "scale-100 opacity-100 blur-0" : "scale-25 opacity-0 blur-[4px]"}`}>
                    <Icon name={t.icon} size={26} filled />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
