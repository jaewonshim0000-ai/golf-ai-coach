/* eslint-disable @next/next/no-img-element -- the landing art is static, pre-sized PNGs in /public/landing */
import Link from "next/link";

import { APP_STORE_URL, ASK_PER_DAY } from "@/lib/billing/plans";
import { PRACTICE_TESTS } from "@/lib/practice/tests";
import { SG_CATEGORIES } from "@/types/golf";

import { serif } from "./fonts";
import "./landing.css";

const ROWS = [
  ["Swing Lab", "/landing/skeleton.png", "h-10 w-7"],
  ["Practice tests", "/landing/target.png", "h-[30px] w-10"],
  ["Rounds", "/landing/course.png", "h-10 w-[30px]"],
  ["Score trend", "/landing/trend.png", "h-7 w-10"],
  ["Ask the coach", "/landing/coach.png", "h-6 w-10"],
] as const;

const POSES = [
  ["address", "Address", "w-[84px]"],
  ["top", "Top of the backswing", "w-[84px]"],
  ["impact", "Impact", "w-[92px]"],
  ["finish", "Finish", "w-[84px]"],
] as const;

// What a new player gets, counted from the app itself so it stays true.
const STATS = [
  [String(SG_CATEGORIES.length), "parts of your game measured"],
  [String(PRACTICE_TESTS.length), "practice tests to fix them"],
  [String(ASK_PER_DAY.free), "free coach answers a day"],
] as const;

const em = "font-[family-name:var(--font-serif)] italic";
const muted = "text-[14.5px] leading-[1.55] text-[#62665E]";

/**
 * The signed-out home on phones (below `md`; the 3D green takes over above
 * it). A dark page of rounded cards: hero, Swing Lab, what's inside,
 * practice, coach, then Get started / Sign in. Colours are fixed, not theme
 * tokens, so it looks the same in light and dark mode.
 */
export function MobileLanding() {
  return (
    <div className={`mlp flex min-h-svh flex-col overflow-hidden bg-[#141612] text-white ${serif.variable}`}>
      <header className="relative h-[640px] shrink-0 overflow-hidden bg-[#1F2A19]">
        <img className="mlp-map absolute -right-[54px] top-[70px] h-[460px] w-[340px] object-contain" src="/landing/course.png" alt="" aria-hidden />
        <img className="mlp-arc absolute -left-1.5 top-[200px] h-[212px] w-[250px] object-contain opacity-90" src="/landing/arc.png" alt="" aria-hidden />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,20,12,.45)_0%,rgba(15,20,12,0)_22%,rgba(15,20,12,0)_46%,rgba(15,20,12,.94)_84%)]" />
        <div className="absolute left-6 right-5 top-[max(54px,calc(env(safe-area-inset-top)+12px))] flex items-center justify-between">
          <span className="text-[20px] font-medium tracking-[0.02em]">GolfDoc</span>
          <Link href="/login" aria-label="Sign in" className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#141612]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M5 8h14M5 12h14M5 16h14" />
            </svg>
          </Link>
        </div>
        <div className="mlp-title absolute inset-x-6 bottom-11 flex flex-col gap-2.5">
          <h1 className="m-0 flex flex-col font-normal">
            <span className={`${em} text-[112px] leading-[0.82] tracking-[-0.02em]`}>Golf</span>
            <span className="text-[30px] font-light leading-[1.1] tracking-[-0.01em]">Doc</span>
          </h1>
          <p className="mt-1.5 max-w-[300px] text-[15px] leading-[1.5] text-white/75">
            Know what to work on next. It reads your swings, practice and rounds, and names the one thing to fix first.
          </p>
          {/* Both classes: hidden in either store app, which already is the app. */}
          <a
            href={APP_STORE_URL}
            className="web-only stripe-only mt-2 flex h-12 items-center self-start rounded-full bg-white px-6 text-[15px] font-semibold text-[#141612]"
          >
            Get the iPhone app
          </a>
          <span aria-hidden className="mt-3.5 h-1 w-[120px] rounded-full bg-white/85" />
        </div>
      </header>

      <section aria-labelledby="mlp-swing" className="flex flex-col gap-2 p-3">
        <div className="relative h-[230px] overflow-hidden rounded-[30px] bg-[#ECE9E0]">
          <span className="absolute left-3.5 top-3.5 inline-flex h-9 items-center rounded-full bg-white px-3.5 text-[12px] font-semibold text-[#141612]">
            01 · Swing Lab
          </span>
          <div className="mlp-poses absolute inset-x-2.5 bottom-[26px] flex items-end justify-between">
            {POSES.map(([file, alt, w]) => (
              <img key={file} src={`/landing/pose-${file}.png`} alt={alt} className={`h-[146px] ${w} min-w-0 object-contain`} />
            ))}
          </div>
          <span aria-hidden className="absolute inset-x-[22px] bottom-[22px] border-t-2 border-dotted border-[#5C7A2A]" />
        </div>
        <div className="rounded-[30px] bg-white px-6 pb-[30px] pt-7 text-[#141612]">
          <h2 id="mlp-swing" className="m-0 flex flex-col font-normal">
            <span className="text-[38px] leading-[1.02] tracking-[-0.025em]">Every swing</span>
            <span className={`${em} text-[42px] leading-none tracking-[-0.01em]`}>scored out of ten</span>
          </h2>
        </div>
        <div className="flex flex-col gap-[22px] rounded-[30px] bg-white px-6 pb-7 pt-[22px] text-[#141612]">
          <div className="flex items-start justify-between">
            <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[20px] bg-[#F2F1EC]">
              <img src="/landing/skeleton.png" alt="" aria-hidden className="h-[46px] w-[30px] object-contain" />
            </span>
            <span aria-hidden className="flex flex-col gap-[5px] pt-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#141612]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#D6D4CC]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#D6D4CC]" />
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            <h3 className="m-0 text-[19px] font-semibold tracking-[-0.01em]">One fault at a time</h3>
            <p className={`m-0 ${muted}`}>
              Film a swing face on or down the line. Your body is tracked frame by frame right on your phone, the swing is scored
              out of 10, and you get the one fault to fix first, with drills for it.
            </p>
            <p className="mt-1 text-[13px] font-semibold text-[#3F5A1A]">5 swing checks · 3 fixes, worst first</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="mlp-inside" className="mx-3 mt-1 flex flex-col gap-[22px] rounded-[34px] bg-white px-4 pb-4 pt-[30px] text-[#141612]">
        <div className="flex flex-col gap-3 px-2">
          <h2 id="mlp-inside" className="m-0 text-[38px] font-normal leading-[1.02] tracking-[-0.025em]">
            What&apos;s inside
          </h2>
          <p className={`m-0 ${muted}`}>
            Your swing videos, practice tests and rounds, read together, so the coach can tell you what matters most.
          </p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {ROWS.map(([label, src, size]) => (
            <li key={label}>
              <Link
                href="/signup"
                className="mlp-row flex h-[76px] items-center justify-between rounded-[22px] bg-[#F4F3EF] pl-5 pr-3 text-[21px] tracking-[-0.01em] text-[#141612]"
              >
                {label}
                <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-white">
                  <img src={src} alt="" aria-hidden className={`${size} object-contain`} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mlp-practice" className="mx-3 mt-3 flex flex-col overflow-hidden rounded-[34px] bg-[#23271F]">
        <div className="flex flex-col gap-3 px-6 pb-[22px] pt-[30px]">
          <span className="text-[12px] font-semibold text-[#A9AD9F]">02 · Practice</span>
          <h2 id="mlp-practice" className="m-0 flex flex-col font-normal">
            <span className="text-[36px] leading-[1.02] tracking-[-0.025em]">Practice you can</span>
            <span className={`${em} text-[42px] leading-none text-[#E8C547]`}>measure</span>
          </h2>
          <p className="m-0 text-[14.5px] leading-[1.55] text-[#B4B8AB]">
            Thirty practice tests for the range, chipping and putting. Your recent rounds decide which come first, and each target
            tightens as you improve.
          </p>
          <div className="flex items-center justify-between pt-1.5">
            <span className="text-[13px] text-[#B4B8AB]">15, 30 or 60 minutes</span>
            <Link
              href="/signup"
              aria-label="Get started and build a session"
              className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#3A3F33] text-white"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M12 5v14M5 12h14" />
              </svg>
            </Link>
          </div>
        </div>
        <div className="relative h-[290px] bg-[repeating-linear-gradient(90deg,#191C15_0px,#191C15_13px,#33392C_13px,#33392C_20px)]">
          <div className="absolute inset-x-[30px] top-[46px] h-[168px] overflow-hidden rounded-md border-[6px] border-[#ECE9E0] bg-[#2B3A1F]">
            <img src="/landing/cones.png" alt="" aria-hidden className="absolute right-2 top-[18px] h-28 w-[170px] max-w-[60%] object-contain" />
            <span className="absolute left-3.5 top-[34px] max-w-[120px] bg-[#5C7A2A] px-2 py-1.5 text-[12px] font-semibold leading-[1.3]">
              Every target tightens as you improve
            </span>
            <span className="absolute bottom-3.5 left-3.5 bg-[#ECE9E0] px-1.5 py-[3px] text-[10px] font-bold tracking-[0.04em] text-[#23271F]">
              GOLFDOC
            </span>
          </div>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[50px] bg-[#D9D6CD]" />
        </div>
      </section>

      <section aria-labelledby="mlp-coach" className="mx-3 mt-3 flex flex-col gap-3.5 rounded-[34px] bg-white px-6 pb-7 pt-[30px] text-[#141612]">
        <span className="text-[12px] font-semibold text-[#62665E]">03 · Coach</span>
        <h2 id="mlp-coach" className="m-0 flex flex-col font-normal">
          <span className="text-[36px] leading-[1.02] tracking-[-0.025em]">Your coach,</span>
          <span className={`${em} text-[42px] leading-none`}>from your numbers</span>
        </h2>
        <p className={`m-0 ${muted}`}>
          Log a round shot by shot or as a live scorecard. See fairways, greens, putts and scrambling, and ask the coach anything
          about your game. It answers from your own data.
        </p>
        <img src="/landing/coach.png" alt="" aria-hidden className="my-1.5 h-28 w-60 self-center object-contain" />
        <dl className="m-0 grid grid-cols-3 gap-2.5 border-t border-[#ECEAE3] pt-4">
          {STATS.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse justify-end gap-1">
              <dt className="text-[12px] leading-[1.35] text-[#62665E]">{label}</dt>
              <dd className="m-0 text-[44px] font-light leading-none tracking-[-0.03em]">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="relative flex flex-1 flex-col gap-[18px] px-6 pb-[max(48px,calc(env(safe-area-inset-bottom)+24px))] pt-[52px]">
        <img src="/landing/flag.png" alt="" aria-hidden className="absolute right-[22px] top-[34px] h-[140px] w-[70px] object-contain" />
        <h2 className="m-0 flex flex-col font-normal">
          <span className={`${em} text-[76px] leading-[0.9]`}>Free</span>
          <span className="text-[36px] font-light leading-[1.05] tracking-[-0.02em]">to start.</span>
        </h2>
        <p className="web-only m-0 max-w-[290px] text-[14.5px] leading-[1.55] text-[#B4B8AB]">
          Premium adds more swings, every round and the full strokes-gained picture.
        </p>
        <div className="flex flex-col gap-2.5 pt-2">
          <Link href="/signup" className="flex h-14 items-center justify-center rounded-full bg-white text-[16px] font-semibold text-[#141612]">
            Get started
          </Link>
          <Link
            href="/login"
            className="flex h-14 items-center justify-center rounded-full border-[1.5px] border-white/50 text-[16px] font-medium text-white"
          >
            Sign in
          </Link>
        </div>
        <Link href="/pricing" className="web-only self-center p-2.5 text-[14px] text-[#B4B8AB] underline underline-offset-[3px]">
          See plans and pricing
        </Link>
        <p className="m-0 text-center text-[12px] text-[#7D8275]">
          <Link href="/support" className="underline underline-offset-2">Help</Link>
          {" · "}
          <Link href="/privacy" className="underline underline-offset-2">Privacy</Link>
          {" · "}
          <Link href="/terms" className="underline underline-offset-2">Terms</Link>
        </p>
      </footer>
    </div>
  );
}
