import type { ReactNode } from "react";

import { ActionBar, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/*
  The pieces each screen's loading state is built from. A loading state is the
  shape of what arrives - the same hero, title, chips and cards in the same
  places - so the page fills in rather than jumping when the data lands. On
  the dark card and the hero art the sweep is the light `skeleton-ink` one.
*/

/** A 44px round button: back, close, menu, avatar. */
export function SkRound({ ink = false, className }: { ink?: boolean; className?: string }) {
  return <Skeleton className={cn("h-11 w-11 shrink-0 rounded-full", ink && "skeleton-ink", className)} />;
}

/** One line of text. */
export function SkLine({ ink = false, className }: { ink?: boolean; className?: string }) {
  return <Skeleton className={cn("h-3 rounded-full", ink && "skeleton-ink", className)} />;
}

/** The top row: something on the left, something on the right. */
export function SkTop({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      {left ?? <span />}
      {right ?? <span />}
    </div>
  );
}

/** A card: white by default, the ink card with `ink`. Children are its placeholder content. */
export function SkCard({ ink = false, className, children }: { ink?: boolean; className?: string; children?: ReactNode }) {
  return (
    <div className={cn("relative flex flex-col gap-3 rounded-[28px] p-4", ink ? "bg-ink" : "bg-surface", className)}>
      {children}
    </div>
  );
}

/** Stone stat circles with a label under each. */
export function SkCircles({ count = 3, size = "h-16 w-16", ink = false }: { count?: number; size?: string; ink?: boolean }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col items-center gap-2">
          <Skeleton className={cn("rounded-full", size, ink && "skeleton-ink")} />
          <SkLine ink={ink} className="h-2 w-12" />
        </div>
      ))}
    </div>
  );
}

/** Screen readers hear one line instead of a page of empty shapes. */
export function SkScreen({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} aria-busy className={cn("flex flex-col gap-3.5", className)}>
      {children}
    </div>
  );
}
