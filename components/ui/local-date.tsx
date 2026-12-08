"use client";

import { useEffect, useState } from "react";

import { formatDate, formatShortDate } from "@/lib/utils";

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
