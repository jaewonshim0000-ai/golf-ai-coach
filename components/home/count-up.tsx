"use client";

import { useEffect, useState } from "react";

/**
 * A number that counts up from zero once the Home cards have risen in.
 * The server renders the real value, so it reads right before scripts run and
 * with reduced motion; the count starts while the card is still faded out.
 */
export function CountUp({ value, digits = 0, delay = 700 }: { value: number; digits?: number; delay?: number }) {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / 900));
      setShown(value * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    setShown(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, delay]);

  return <>{digits ? shown.toFixed(digits) : Math.round(shown)}</>;
}
