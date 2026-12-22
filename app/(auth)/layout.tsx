/* eslint-disable @next/next/no-img-element -- the art is static, pre-sized PNGs in /public/landing */
import Link from "next/link";

import { serif } from "@/components/landing/fonts";
import "@/components/landing/landing.css";

const em = "font-[family-name:var(--font-serif)] italic font-normal";

/** Sign-in and password reset, in the same dark design as create-account. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`su min-h-svh bg-[#141612] p-3 text-white lg:p-6 ${serif.variable}`}>
      <div className="mx-auto grid min-h-[calc(100svh-24px)] max-w-[1440px] gap-3 lg:min-h-[calc(100svh-48px)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-4">
        <section aria-label="GolfDoc" className="relative flex flex-col overflow-hidden rounded-[32px] bg-[#1F2A19] px-6 pt-6 lg:min-h-[700px] lg:rounded-[40px] lg:px-12 lg:pt-9">
          <div className="relative z-10 flex items-center justify-between">
            <Link href="/" className="text-[22px] font-medium tracking-[0.02em]">GolfDoc</Link>
            <Link href="/pricing" className="web-only inline-flex h-10 items-center rounded-full bg-white/10 px-4 text-[14px] font-medium hover:text-[#E8C547]">See plans</Link>
          </div>
          <img src="/landing/green.png" alt="" aria-hidden className="su-float absolute -right-[60px] top-[90px] hidden h-[300px] w-[440px] object-contain opacity-90 lg:block" />
          <img src="/landing/ob-tee.png" alt="" aria-hidden className="su-ball absolute right-[70px] top-[70px] hidden h-[162px] w-[100px] object-contain lg:block" />
          <div className="su-title relative mt-auto flex flex-col gap-[14px] pb-6 pt-10 lg:pb-12">
            <h1 className="flex flex-col font-normal">
              <span className="text-[32px] font-light leading-none tracking-[-0.02em] lg:text-[48px]">Welcome</span>
              <span className={`${em} text-[84px] leading-[0.85] tracking-[-0.025em] lg:text-[160px]`}>back.</span>
            </h1>
            <p className="max-w-[460px] text-[16px] leading-normal text-white/70 lg:text-[18px]">
              Your swings, practice and rounds are where you left them.
            </p>
          </div>
        </section>

        <main className="flex flex-col items-center justify-center gap-8 rounded-[32px] bg-white px-5 py-8 text-[#141612] lg:rounded-[40px] lg:p-12">
          <div className="su-sheet flex w-full max-w-[440px] flex-col gap-3.5">{children}</div>
          <p className="text-center text-[13px] text-[#62665E]">
            <span className="web-only">
              <Link href="/pricing" className="underline underline-offset-2">Pricing</Link>
              {" · "}
            </span>
            <Link href="/support" className="underline underline-offset-2">Help</Link>
            {" · "}
            <Link href="/privacy" className="underline underline-offset-2">Privacy</Link>
            {" · "}
            <Link href="/terms" className="underline underline-offset-2">Terms</Link>
          </p>
        </main>
      </div>
    </div>
  );
}
