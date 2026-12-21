"use client";

import { useSyncExternalStore } from "react";

import { staticPath } from "./routes";

/**
 * What the phone app's screens share: every route it was built with (from
 * scripts/build-app.ts), how to move between them, and a counter that goes
 * up whenever the player's data may have changed, so screens load again
 * where the website would re-render on the server.
 */
export const ROUTES: string[] = JSON.parse(process.env.NEXT_PUBLIC_APP_ROUTES || "[]");

let go: (href: string) => void = (href) => window.location.assign(href);
let version = 0;
const listeners = new Set<() => void>();

export function setNavigator(navigate: (href: string) => void) {
  go = navigate;
}

/** Where a server action's redirect() sends the player. */
export function navigate(href: string) {
  if (/^https?:/.test(href)) window.location.assign(href);
  else go(href);
}

/** Where a reload is taking the player back to; until it gets there, pages don't redirect (lib/app-bundle/app-page.tsx). */
let resuming: string | null = null;

export function setResuming(path: string | null) {
  resuming = path;
}

export function isResuming(): boolean {
  return resuming !== null;
}

export function refreshData() {
  version++;
  for (const listener of listeners) listener();
}

export function useDataVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}

/**
 * Next asks for /rounds/8f3c/play.txt when it moves to a page; the app only
 * has /rounds/_/play.txt. Installed as this module loads, before the first
 * link can prefetch.
 */
if (typeof window !== "undefined" && ROUTES.length) {
  const base = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const raw = input instanceof Request ? input.url : String(input);
    const url = new URL(raw, window.location.href);
    if (url.origin === window.location.origin && url.pathname.endsWith(".txt")) {
      const page = url.pathname.slice(0, -".txt".length);
      const mapped = staticPath(ROUTES, page);
      if (mapped !== page) {
        url.pathname = `${mapped}.txt`;
        return base(input instanceof Request ? new Request(url, input) : url.toString(), init);
      }
    }
    return base(input, init);
  };
}
