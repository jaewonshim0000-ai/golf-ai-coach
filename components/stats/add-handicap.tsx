import Link from "next/link";

/** Without a handicap the comparison is a tour player; this is the way to a fairer one. */
export function AddHandicap() {
  return (
    <Link href="/profile" className="inline-flex min-h-11 items-center text-[13px] font-semibold text-accent underline underline-offset-2">
      Add your handicap to compare with your level
    </Link>
  );
}
