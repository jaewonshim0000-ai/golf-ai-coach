/** Plans while they load: the page's dark ground, so the cards don't flash in over a light screen. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading plans" className="min-h-svh bg-[#141612]">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-3 px-3 pt-24 lg:px-8">
        <div className="h-[420px] animate-pulse rounded-[32px] bg-[#1F2A19] lg:h-[520px] lg:rounded-[40px]" />
      </div>
    </div>
  );
}
