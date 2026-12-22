/** The two-line title of the auth sheets: plain, then serif italic, as on create-account. */
export function AuthHeading({ plain, accent }: { plain: string; accent: string }) {
  return (
    <h2 className="mb-2.5 flex flex-col font-normal">
      <span className="text-[34px] leading-[1.05] tracking-[-0.025em] lg:text-[40px]">{plain}</span>
      <span className="font-[family-name:var(--font-serif)] text-[48px] font-normal italic leading-[0.95] lg:text-[56px]">{accent}</span>
    </h2>
  );
}
