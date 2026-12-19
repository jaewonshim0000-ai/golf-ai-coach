/* eslint-disable @next/next/no-img-element -- the art is static, pre-sized PNGs in /public/landing */
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { SignupForm } from "@/components/auth/signup-form";
import { serif } from "@/components/landing/fonts";
import "@/components/landing/landing.css";
import { ASK_PER_DAY, LIMITS } from "@/lib/billing/plans";
import { mode } from "@/lib/db/repo";

export const metadata: Metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

const em = "font-[family-name:var(--font-serif)] italic font-normal";
const POSES: [file: string, alt: string][] = [
  ["pose-address", "Address"],
  ["pose-top", "Top of the backswing"],
  ["pose-impact", "Impact"],
  ["pose-finish", "Finish"],
];

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  if (mode() === "setup") redirect("/setup");
  if (mode() === "demo") redirect("/home");
  const wanted = (await searchParams).plan;
  const plan = wanted === "pro" ? "Pro" : wanted === "premium" ? "Premium" : null;
  const chips = [
    `${LIMITS.free.swing} swing analyses a month`,
    `${LIMITS.free.round} rounds a month`,
    `${ASK_PER_DAY.free} coach answers a day`,
  ];

  return (
    <div className={`su min-h-svh bg-[#141612] p-3 text-white lg:p-6 ${serif.variable}`}>
      <div className="mx-auto grid min-h-[calc(100svh-24px)] max-w-[1440px] gap-3 lg:min-h-[calc(100svh-48px)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-4">
        <section aria-label="What you get" className="relative flex flex-col overflow-hidden rounded-[32px] bg-[#1F2A19] px-6 pt-6 lg:min-h-[780px] lg:rounded-[40px] lg:px-12 lg:pt-9">
          <div className="relative z-10 flex items-center justify-between">
            <Link href="/" className="text-[22px] font-medium tracking-[0.02em]">GolfDoc</Link>
            <Link href="/pricing" className="web-only inline-flex h-10 items-center rounded-full bg-white/10 px-4 text-[14px] font-medium hover:text-[#E8C547]">See plans</Link>
          </div>
          <img src="/landing/green.png" alt="" aria-hidden className="su-float absolute -right-[60px] top-[90px] hidden h-[300px] w-[440px] object-contain opacity-90 lg:block" />
          <img src="/landing/ob-tee.png" alt="" aria-hidden className="su-ball absolute right-[70px] top-[70px] hidden h-[162px] w-[100px] object-contain lg:block" />
          <div className="su-title relative mt-auto flex flex-col gap-[18px] pb-6 pt-12 lg:pb-9">
            <h1 className="flex flex-col font-normal">
              <span className="text-[36px] font-light leading-none tracking-[-0.02em] lg:text-[48px]">Start</span>
              <span className={`${em} text-[112px] leading-[0.82] tracking-[-0.025em] lg:text-[180px]`}>free.</span>
            </h1>
            <p className="max-w-[460px] text-[16px] leading-normal text-white/70 lg:text-[18px]">
              Film a swing, log a round, and get the one thing to work on next.
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {chips.map((chip) => (
                <li key={chip} className="inline-flex h-8 items-center rounded-full bg-white/[0.12] px-3 text-[12.5px] font-medium">{chip}</li>
              ))}
            </ul>
          </div>
          <div className="relative -mx-12 hidden h-[230px] rounded-t-[34px] bg-[#ECE9E0] lg:block">
            <div className="su-poses absolute inset-x-[6%] bottom-7 flex items-end justify-between">
              {POSES.map(([file, alt]) => (
                <img key={file} src={`/landing/${file}.png`} alt={alt} className="h-[170px] w-[100px] object-contain" />
              ))}
            </div>
            <span aria-hidden className="absolute inset-x-[6%] bottom-[22px] border-t-2 border-dotted border-[#5C7A2A]" />
          </div>
        </section>

        <main className="flex items-center justify-center rounded-[32px] bg-white px-5 py-8 text-[#141612] lg:rounded-[40px] lg:p-12">
          <div className="su-sheet flex w-full max-w-[440px] flex-col gap-3.5">
            <h2 className="mb-2.5 flex flex-col font-normal">
              <span className="text-[34px] leading-[1.05] tracking-[-0.025em] lg:text-[40px]">Create your</span>
              <span className={`${em} text-[48px] leading-[0.95] lg:text-[56px]`}>account</span>
            </h2>
            {plan ? (
              <p className="flex items-center gap-3 rounded-[20px] bg-[#23271F] px-4 py-3.5 text-[14px] leading-[1.45] text-[#DADDD2]">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#E8C547]" />
                Create your account and set up your profile, then you can upgrade to {plan}.
              </p>
            ) : null}
            <SignupForm wantsPremium={plan !== null} />
            <p className="text-center text-[14px] text-[#62665E]">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-[#141612] underline">Sign in</Link>
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
