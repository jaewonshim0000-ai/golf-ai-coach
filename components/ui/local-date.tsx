"use client";

import { useEffect, useState } from "react";

import { formatDate, formatShortDate, localDay, relativeDays } from "@/lib/utils";

/**
 * A moment as the player's own calendar date. The server only knows UTC, so an
 * evening session in the Americas would read as tomorrow; the browser's time
 * zone takes over as soon as the page is live.
 */
export function LocalDate({ iso, short = false }: { iso: string; short?: boolean }) {
  const [text, setText] = useState(() => (short ? formatShortDate(iso) : formatDate(iso)));
  useEffect(() => {
    setText(
      new Date(iso).toLocaleDateString(undefined, short ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }),
    );
  }, [iso, short]);
  return <span suppressHydrationWarning>{text}</span>;
}

/**
 * Today in the player's time zone. The first render matches the server's day;
 * after hydration it switches to the browser's, so an evening in the Americas
 * is not logged as tomorrow.
 */
export function useLocalDay(): string {
  const [day, setDay] = useState(() => localDay());
  useEffect(() => setDay(localDay()), []);
  return day;
}

/** "Today", "Yesterday", "3 days ago" for a calendar date, counted from the player's own today. */
export function RelativeDay({ day }: { day: string }) {
  const today = useLocalDay();
  return <span suppressHydrationWarning>{relativeDays(day, new Date(`${today}T12:00:00.000Z`))}</span>;
}
