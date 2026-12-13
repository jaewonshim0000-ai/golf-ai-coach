import { Skeleton } from "@/components/ui/primitives";

/** Any screen while it loads: the title block every page opens with, then its cards. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" aria-busy className="space-y-5">
      <div className="space-y-3 pt-1">
        <Skeleton className="h-3 w-24 rounded-md" />
        <Skeleton className="h-12 w-56 rounded-xl" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-40 w-full rounded-[22px]" />
      <Skeleton className="h-28 w-full rounded-[22px]" />
      <Skeleton className="h-28 w-full rounded-[22px]" />
    </div>
  );
}
