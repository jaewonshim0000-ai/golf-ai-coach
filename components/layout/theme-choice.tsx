"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

import { THEME_COLOR, THEME_KEY, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: [Theme, string, typeof Moon][] = [
  ["dark", "Dark", Moon],
  ["light", "Light", Sun],
];

/** Dark or light colors for the app, a settings row for Profile. */
export function ThemeChoice() {
  // Unknown until mounted: the server can't see the device's pick.
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark"), []);

  function pick(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    if (next === "light") root.dataset.theme = "light";
    else delete root.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[next]);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode: it still applies until the page reloads.
    }
  }

  return (
    <div className="flex items-center gap-3 p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
        {theme === "light" ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p id="theme-label" className="text-[14px] font-semibold">Colors</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg-muted">Dark or light, on this device.</p>
      </div>
      <div role="group" aria-labelledby="theme-label" className="flex shrink-0 rounded-full bg-track p-1">
        {OPTIONS.map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            onClick={() => pick(value)}
            aria-pressed={theme === value}
            className={cn(
              "press inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              theme === value ? "bg-accent text-accent-fg" : "text-fg-muted hover:text-fg",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
