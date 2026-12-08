"use client";

import { useEffect, useState } from "react";

const label = (now: Date) =>
  `${now.toLocaleDateString("en-US", { weekday: "long" })} · ${now.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;

/**
 * Today's date as the eyebrow over the greeting, in the player's own time
 * zone: the server renders its own (UTC) day, the browser corrects it.
 */
export function TodayDate({ className }: { className?: string }) {
  const [text, setText] = useState(() => label(new Date()));
  useEffect(() => setText(label(new Date())), []);
  return (
    <span suppressHydrationWarning className={className}>
      {text}
    </span>
  );
}
