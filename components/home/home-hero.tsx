"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * The Home banner, with motion: the course art settles in, a ball flies onto
 * the green, the greeting rises line by line, and on scroll the art drifts
 * slower than the page while a compact header takes over at the top.
 * Styles are in app/(app)/home/home.css.
 */
export function HomeHero({ firstName, description, initials, pills }: {
  firstName: string;
  description: string;
  initials: string;
  pills: { label: string; solid?: boolean }[];
}) {
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    // SMIL times count from when the page first loaded; restart them for a client-side visit.
    svg.current?.setCurrentTime(0);

    // The scroll position as a unitless --hy, so CSS does the parallax and the header fade.
    const root = document.documentElement;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => root.style.setProperty("--hy", String(Math.min(window.scrollY, 400))));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      root.style.removeProperty("--hy");
    };
  }, []);

  const title = firstName ? <><span className="hh-line">Hello</span><span className="hh-line">{firstName}!</span></> : <span className="hh-line">Welcome</span>;

  return (
    <>
      <header className="home-hero page-hero relative isolate -mx-4 -mb-11 -mt-[calc(1.25rem+env(safe-area-inset-top))] flex min-h-[320px] flex-col justify-end overflow-hidden rounded-b-[32px] text-white md:-mx-8 md:-mt-8 md:min-h-[340px]">
        <div className="hh-parallax absolute inset-0" aria-hidden>
          <svg ref={svg} className="hh-settle" viewBox="0 0 1088 340" preserveAspectRatio="xMidYMid slice">
            <g transform="scale(2.79 1.03)">
              <rect width="390" height="330" fill="#D9E0CB" />
              <path d="M0 112 Q70 86 140 106 T270 98 T390 106 V330 H0Z" fill="#9AAE74" />
              <path d="M0 150 C20 128 34 140 48 130 C62 118 76 136 92 126 C110 114 122 134 140 124 C160 112 174 132 192 122 C212 110 226 130 246 120 C266 108 280 128 300 118 C320 108 336 126 354 118 C370 112 382 122 390 118 V330 H0Z" fill="#3E5426" />
              <path d="M0 196 Q195 164 390 190 V330 H0Z" fill="#7C9C45" />
              <path d="M0 256 Q195 234 390 260 V330 H0Z" fill="#62832F" />
            </g>
            <ellipse cx="820" cy="208" rx="130" ry="15" fill="#A6C266" />
            <rect x="138" y="300" width="24" height="6" rx="3" fill="#A6C266" />
            <line x1="822" y1="160" x2="822" y2="208" stroke="#F4F1E8" strokeWidth="2.5" />
            <path className="hh-flag" d="M822 160 l24 7 -24 7z" fill="#E8C547" />
            <ellipse cx="822" cy="208" rx="3.5" ry="1.6" fill="#2E3B1C" />
            <g className="hh-ball">
              <ellipse cx="808" cy="211" rx="6" ry="2" fill="#1E2A12" opacity="0">
                <animate attributeName="opacity" from="0" to="0.45" begin="1.6s" dur="0.3s" fill="freeze" />
              </ellipse>
              <circle r="4.5" fill="#FFFFFF" opacity="0">
                <animateMotion path="M 150 298 Q 470 -20 806 210" begin="0.55s" dur="1.1s" fill="freeze" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".3 .55 .45 1" />
                <animate attributeName="opacity" values="0;1;1" keyTimes="0;0.1;1" begin="0.55s" dur="1.1s" fill="freeze" />
              </circle>
            </g>
          </svg>
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(20_24_15_/_0.38)_0%,rgb(20_24_15_/_0.3)_34%,rgb(20_24_15_/_0.58)_62%,rgb(20_24_15_/_0.82)_100%)]" />
        <Link
          href="/profile"
          aria-label="Profile"
          className="hh-pop-avatar absolute right-5 top-[calc(1.25rem+env(safe-area-inset-top))] z-10 flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-[#5c7a2a] text-[14px] font-bold text-white md:right-7 md:top-7"
        >
          {initials || "You"}
        </Link>
        <div className="hh-copy relative z-10 px-5 pb-14 [text-shadow:0_1px_12px_rgb(10_14_6_/_0.45)] md:px-8">
          <p className="hh-eyebrow dsp text-[12px] tracking-[0.1em]">GolfDoc</p>
          <h1 className="dsp mt-1.5 text-[48px] leading-[0.98] md:text-[64px]">{title}</h1>
          <p className="hh-desc mt-2.5 max-w-[420px] text-[14px] font-semibold leading-[1.45] text-white/90">{description}</p>
          {pills.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {pills.map(({ label, solid }) => (
                <span key={label} className={`hh-pop tabular inline-flex h-[30px] items-center rounded-full px-3 text-[13px] font-bold ${solid ? "bg-white text-[#1e211b]" : "bg-white/20 text-white"}`}>
                  {label}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      {/* Takes over at the top once the banner has scrolled away; the banner's links are still the real ones. */}
      <div aria-hidden className="hh-compact pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b border-border-strong/60 bg-bg/80 px-5 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur-xl backdrop-saturate-[1.8] md:left-60 md:h-[72px] md:px-8 md:py-0">
        <span className="dsp text-[22px] leading-none md:text-[24px]">{firstName ? `Hello ${firstName}!` : "Welcome"}</span>
        <span className="flex items-center gap-2">
          {pills.map(({ label }) => (
            <span key={label} className="tabular hidden h-[30px] items-center rounded-full bg-surface px-3 text-[13px] font-bold sm:inline-flex">{label}</span>
          ))}
          <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full border-2 border-white bg-[#5c7a2a] text-[12px] font-bold text-white">{initials || "You"}</span>
        </span>
      </div>
    </>
  );
}
