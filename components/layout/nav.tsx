"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flag, House, Target, User, Video } from "lucide-react";

import { cn } from "@/lib/utils";

/*
  Home, then three destinations plus you: practice, play, swing. Home is the
  landing screen: it says what to do next and leads to the others. Stats live
  inside play, since they are a reading of the rounds rather than a place.
*/
const ITEMS = [
  { href: "/home", label: "Home", short: "Home", icon: House },
  { href: "/practice", label: "Practice", short: "Practice", icon: Target },
  { href: "/rounds", label: "Play", short: "Play", icon: Flag },
  { href: "/swing", label: "Swing", short: "Swing", icon: Video },
  { href: "/profile", label: "Profile", short: "You", icon: User },
] as const;
// On the phone bar Home sits in the middle, under the thumb.
const BAR_ITEMS = [ITEMS[1], ITEMS[2], ITEMS[0], ITEMS[3], ITEMS[4]];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ mode }: { mode: "demo" | "supabase" | "setup" }) {
  const pathname = usePathname();
  const current = ITEMS.findIndex(({ href }) => isActive(pathname, href));

  return (
    <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col bg-ink text-ink-fg md:flex">
      <Link href="/home" className="flex items-center gap-2.5 px-5 py-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-white bg-accent text-white">
          <Flag className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="font-display text-[18px] uppercase tracking-[0.02em]">GolfDoc</span>
          <span className="dsp text-[10px] text-gold">Learns your game</span>
        </span>
      </Link>

      <nav className="relative flex flex-1 flex-col gap-1.5 px-3">
        {/* One highlight that slides to the current tab (48px rows, 6px apart); the sidebar stays mounted between pages. */}
        {current >= 0 ? (
          <span
            aria-hidden
            className="absolute inset-x-3 top-0 h-12 rounded-full bg-accent transition-transform duration-[450ms] ease-[var(--ease-momentum)] motion-reduce:transition-none"
            style={{ transform: `translateY(${current * 54}px)` }}
          />
        ) : null}
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "press font-display relative flex h-12 items-center gap-3 rounded-full px-4 text-[15px] uppercase tracking-[0.05em] transition-[color,background-color,transform] duration-200",
                active ? "text-accent-fg" : "text-[#c9ccbf] hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2 : 1.9} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="dsp px-5 py-5 text-[10px] text-[#c9ccbf]">
        {mode === "demo" ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-gold" />
            Demo mode
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Connected
          </span>
        )}
      </div>
    </aside>
  );
}

/**
 * The floating tab bar: a dark pill above the content. The current tab opens
 * into an olive pill with its name; the others are icons. The page fades out
 * under it instead of stopping at a rule.
 */
export function MobileNav() {
  const pathname = usePathname();

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-32 bg-[linear-gradient(180deg,transparent,color-mix(in_oklab,var(--c-bg)_92%,transparent)_58%)] md:hidden"
      />
      <nav
        aria-label="Primary"
        className="fixed inset-x-5 bottom-[calc(1.375rem+env(safe-area-inset-bottom))] z-40 flex h-16 items-center justify-between rounded-full bg-ink px-2 shadow-[var(--shadow-raised)] md:hidden"
      >
        {BAR_ITEMS.map(({ href, short, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return active ? (
            /* Keyed by state so the pill replays its opening on every tab change. */
            <Link
              key={`${href}:on`}
              href={href}
              aria-current="page"
              className="nav-pill press font-display flex h-12 items-center gap-2 rounded-full bg-accent px-4 text-[15px] uppercase tracking-[0.05em] text-accent-fg"
            >
              <Icon className="h-5 w-5" strokeWidth={2} />
              {short}
            </Link>
          ) : (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className="press flex h-12 w-11 items-center justify-center rounded-full text-[#c9ccbf] transition-colors hover:text-white"
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
            </Link>
          );
        })}
      </nav>
    </>
  );
}
