"use client";
/* eslint-disable @next/next/no-img-element -- the art is static, pre-sized PNGs in /public/landing */

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";

import { completeOnboardingAction } from "@/app/actions";
import { serif } from "@/components/landing/fonts";
import "@/components/landing/landing.css";
import { IDLE } from "@/lib/action-state";
import { CLUBS, CLUB_LABELS, type DominantHand, type ExperienceLevel, type MissDirection, type SwingPattern } from "@/types/golf";
import { GOALS, PRACTICE_FACILITIES, type Goal, type PracticeFacility } from "@/types/player";

/**
 * First-run setup, one question a screen: name and hand, handicap,
 * experience, score, driver, ball flight, miss, goal, practice time, where you
 * practice, the bag, then a player card to confirm. Phones get the question
 * alone; desktop adds a side panel with the steps and a picture per question.
 * Every answer rides in hidden inputs to the same action the profile page uses.
 */

const LAST = 11;
/** Which of the four groups (and "All set") each question is in, and where each group starts. */
const GROUP_OF = [0, 0, 0, 1, 1, 1, 1, 2, 3, 3, 3, 4];
const STARTS = [0, 3, 7, 8, 11];
const GROUPS = ["About you", "Your game", "Goals", "Practice", "All set"];
/** The desktop panel's picture for each question. */
const ART = ["ob-radar", "ob-medal", "ob-shoe", "ob-green", "ob-driver", "arc", "ob-target", "ob-trophy", "ob-timer", "ob-hole", "iron", "pose-finish"];
/** Where a server error on a field sends the player back to. */
const STEP_OF: Record<string, number> = {
  display_name: 0, dominant_hand: 0, handicap_index: 1, experience_level: 2, typical_score: 3, average_driver_distance: 4,
  swing_pattern: 5, common_miss: 6, primary_goal: 7, practice_days_per_week: 8, typical_practice_duration: 8, facilities: 9, bag: 10,
};

const LEVELS: [ExperienceLevel, string, string][] = [
  ["beginner", "Beginner", "Still learning the basics"],
  ["intermediate", "Intermediate", "Play regularly, breaking 100"],
  ["advanced", "Advanced", "Single digits or close"],
  ["competitive", "Competitive", "Play in events"],
];
const FLIGHTS: [SwingPattern, string, string][] = [
  ["draw", "Draw", "M70 84 C 104 60, 106 30, 78 8"],
  ["fade", "Fade", "M70 84 C 36 60, 34 30, 62 8"],
  ["neutral", "Straight", "M70 84 L 70 8"],
  ["unknown", "Not sure", "M70 84 C 96 64, 44 36, 70 8"],
];
/** The seven misses placed around the target, as left/top percentages. */
const MISSES: [MissDirection, string, string, string][] = [
  ["long", "Long", "50%", "9%"],
  ["pull", "Pull", "24%", "28%"],
  ["push", "Push", "76%", "28%"],
  ["left", "Left", "13%", "58%"],
  ["straight", "Straight", "50%", "64%"],
  ["right", "Right", "87%", "58%"],
  ["short", "Short", "50%", "90%"],
];
/** The goals in the player's own words; the profile page keeps GOAL_LABELS. */
const GOAL_WORDS: Record<Goal, string> = {
  break_100: "Break 100", break_90: "Break 90", break_80: "Break 80", break_par: "Break par", lower_handicap: "Lower my handicap",
  improve_consistency: "Be more consistent", improve_driving: "Drive better", improve_approach: "Hit better approaches",
  improve_short_game: "Sharpen my short game", improve_putting: "Putt better", tournament_prep: "Get ready for an event",
};
const PLACES: Record<PracticeFacility, string> = {
  range: "Driving range", putting_green: "Putting green", short_game_area: "Short-game area", bunker: "Practice bunker",
  simulator: "Simulator", home_net: "Net at home",
};
const MINUTES = [15, 30, 45, 60, 90, 120];
const DEFAULT_BAG = ["driver", "3_wood", "4_hybrid", "5_iron", "6_iron", "7_iron", "8_iron", "9_iron", "pw", "gw", "sw", "putter"];

const em = "font-[family-name:var(--font-serif)] italic font-normal";
/** A dark choice tile, gold when picked; and the light version used on white cards. */
const pick = (on: boolean) => (on ? "bg-[#E8C547] text-[#141612]" : "bg-[#23271F] text-[#D6D9CE]");
const pickLight = (on: boolean) => (on ? "bg-[#141612] text-white" : "bg-[#F2F1EC] text-[#141612]");
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function Title({ top, children }: { top: string; children: ReactNode }) {
  return (
    <h1 tabIndex={-1} className="m-0 flex flex-col font-normal">
      <span className="text-[34px] font-light leading-[1.05] tracking-[-0.02em] lg:text-[40px]">{top}</span>
      <span className={`text-[54px] leading-[0.95] lg:text-[84px] lg:leading-[0.92] ${em}`}>{children}</span>
    </h1>
  );
}

/** The phone's small picture beside the question; desktop shows a big one in the side panel instead. */
function Art({ src, className }: { src: string; className: string }) {
  return <img className={`ob-art absolute object-contain lg:hidden ${className}`} src={`/landing/${src}.png`} alt="" aria-hidden />;
}

const Minus = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M5 12h14" />
  </svg>
);
const Plus = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/** A white card with − and + either side of a big number. */
function Stepper({ label, down, up, children, small }: { label: string; down: () => void; up: () => void; children: ReactNode; small?: boolean }) {
  const btn = `flex shrink-0 items-center justify-center bg-[#F2F1EC] text-[#141612] ${small ? "h-14 w-14 rounded-[18px]" : "h-[60px] w-[60px] rounded-[20px]"}`;
  return (
    <div className="flex items-center justify-between">
      <button type="button" onClick={down} aria-label={`Lower ${label}`} className={btn}>
        <Minus />
      </button>
      <output aria-live="polite" aria-label={label}>{children}</output>
      <button type="button" onClick={up} aria-label={`Raise ${label}`} className={btn}>
        <Plus />
      </button>
    </div>
  );
}

export function OnboardingFlow() {
  const [state, formAction, pending] = useActionState(completeOnboardingAction, IDLE);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [hand, setHand] = useState<DominantHand>("right");
  const [hcp, setHcp] = useState<number | null>(null);
  const [level, setLevel] = useState<ExperienceLevel>("intermediate");
  const [score, setScore] = useState<number | null>(90);
  const [drive, setDrive] = useState<number | null>(230);
  const [flight, setFlight] = useState<SwingPattern>("unknown");
  const [miss, setMiss] = useState<MissDirection | null>(null);
  const [goal, setGoal] = useState<Goal>("lower_handicap");
  const [days, setDays] = useState(3);
  const [mins, setMins] = useState(45);
  const [places, setPlaces] = useState<PracticeFacility[]>(["range"]);
  const [bag, setBag] = useState<string[]>(DEFAULT_BAG);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const heading = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);
  // A new question is announced and focused, except the first one on arrival.
  useEffect(() => {
    if (moved.current) heading.current?.querySelector("h1")?.focus();
    moved.current = true;
  }, [step]);
  useEffect(() => {
    const field = Object.keys(state.errors ?? {})[0];
    if (field) setStep(STEP_OF[field] ?? 0);
  }, [state.errors]);

  function go(to: number) {
    clearTimeout(timer.current);
    if (to > 0 && step === 0 && !name.trim()) {
      setNameError(true);
      return;
    }
    setStep(clamp(to, 0, LAST));
  }
  /** Single-choice answers move on by themselves, after a beat to see the pick. */
  function choose(apply: () => void) {
    apply();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStep((s) => Math.min(LAST, s + 1)), 320);
  }
  /** Skipping leaves an answer blank where it can be; the rest keep their default. */
  function skip() {
    if (step === 1) setHcp(null);
    if (step === 3) setScore(null);
    if (step === 4) setDrive(null);
    if (step === 5) setFlight("unknown");
    if (step === 6) setMiss(null);
    go(step + 1);
  }
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const group = GROUP_OF[step]!;
  const shownName = name.trim() || "golfer";
  const flightName = FLIGHTS.find(([id]) => id === flight)![1];
  const missName = miss ? MISSES.find(([id]) => id === miss)![1] : "Not sure";
  const serverError = !state.ok && state.message ? state.message : null;

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        // Enter in the name box, or anywhere before the card, moves on rather than saving.
        if (step < LAST) {
          event.preventDefault();
          go(step + 1);
        }
      }}
      className={`ob min-h-svh bg-[#141612] text-white lg:p-6 ${serif.variable}`}
    >
      <input type="hidden" name="display_name" value={name} />
      <input type="hidden" name="dominant_hand" value={hand} />
      <input type="hidden" name="handicap_index" value={hcp ?? ""} />
      <input type="hidden" name="experience_level" value={level} />
      <input type="hidden" name="typical_score" value={score ?? ""} />
      <input type="hidden" name="average_driver_distance" value={drive ?? ""} />
      <input type="hidden" name="swing_pattern" value={flight} />
      <input type="hidden" name="common_miss" value={miss ?? ""} />
      <input type="hidden" name="primary_goal" value={goal} />
      <input type="hidden" name="practice_days_per_week" value={days} />
      <input type="hidden" name="typical_practice_duration" value={mins} />
      {places.map((p) => <input key={p} type="hidden" name="facilities" value={p} />)}
      {bag.map((c) => <input key={c} type="hidden" name="bag" value={c} />)}

      <div className="mx-auto grid min-h-svh max-w-[1440px] gap-4 lg:min-h-[calc(100svh-48px)] lg:grid-cols-[minmax(320px,5fr)_minmax(0,7fr)]">
        <aside aria-label="Setup steps" className="relative hidden flex-col gap-6 overflow-hidden rounded-[40px] bg-[#1F2A19] px-8 pb-8 pt-9 lg:flex">
          <div className="flex items-center justify-between">
            <span className="text-[22px] font-medium tracking-[0.02em]">GolfDoc</span>
            <span className="inline-flex h-[34px] items-center rounded-full bg-white/10 px-3.5 text-[13px] font-medium text-[#DADDD2]">About 2 minutes</span>
          </div>
          <div aria-hidden className="relative min-h-[300px] flex-1">
            <div className="absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-dashed border-white/15" />
            <div className="absolute left-1/2 top-1/2 h-[210px] w-[210px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/5" />
            <img key={step} className="ob-art absolute left-1/2 top-1/2 -ml-[130px] -mt-[130px] h-[260px] w-[260px] object-contain" src={`/landing/${ART[step]}.png`} alt="" />
          </div>
          <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
            {[0, 1, 2, 3].map((g) => {
              const status = step >= STARTS[g + 1]! ? "done" : step >= STARTS[g]! ? "now" : "next";
              const count = STARTS[g + 1]! - STARTS[g]!;
              return (
                <li
                  key={g}
                  aria-current={status === "now" ? "step" : undefined}
                  className={`ob-step flex h-[68px] items-center justify-between rounded-[22px] pl-5 pr-3 ${
                    status === "now" ? "bg-white text-[#141612]" : status === "done" ? "bg-[#2E3328]" : "text-[#A9AD9F]"
                  }`}
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[18px] font-medium tracking-[-0.01em]">{GROUPS[g]}</span>
                    <span className="text-[12.5px] opacity-70">
                      {status === "done" ? "Done" : status === "now" ? `${step - STARTS[g]! + 1} of ${count}` : `${count} question${count === 1 ? "" : "s"}`}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={`flex h-11 w-11 items-center justify-center rounded-[14px] text-[15px] font-semibold text-[#141612] ${
                      status === "done" ? "bg-[#E8C547]" : status === "now" ? "bg-[#F2F1EC]" : "bg-[#2E3328] text-[#A9AD9F]"
                    }`}
                  >
                    {status === "done" ? "✓" : g + 1}
                  </span>
                </li>
              );
            })}
          </ol>
        </aside>

        <main className="flex min-w-0 flex-col px-5 pb-36 pt-[max(54px,calc(env(safe-area-inset-top)+12px))] lg:rounded-[40px] lg:bg-[#191B16] lg:px-14 lg:py-9">
          <div className="flex items-center gap-3.5 lg:gap-4">
            <button
              type="button"
              onClick={() => go(step - 1)}
              disabled={step === 0}
              aria-label="Back"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#141612] disabled:bg-[#5A5F52]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <div
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={0}
              aria-valuemax={LAST}
              aria-valuenow={step}
              className="grid flex-1 grid-cols-4 gap-[5px] lg:max-w-[420px]"
            >
              {[0, 1, 2, 3].map((g) => {
                const a = STARTS[g]!;
                const b = STARTS[g + 1]!;
                const done = step >= b ? 1 : step < a ? 0 : (step - a + 1) / (b - a);
                return (
                  <div key={g} className="h-[5px] overflow-hidden rounded-full bg-[#33372D]">
                    <div className="ob-fill h-full rounded-full bg-[#E8C547]" style={{ width: `${Math.round(done * 100)}%` }} />
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={skip}
              className={`h-11 px-1 text-[14px] font-medium text-[#B4B8AB] lg:hidden ${step === 0 || step === LAST ? "invisible" : ""}`}
            >
              Skip
            </button>
            <span className="ml-auto hidden text-[14px] text-[#A9AD9F] lg:inline">
              {GROUPS[group]} · {step < LAST ? `${step + 1} / ${LAST}` : "Done"}
            </span>
          </div>
          <p className="ml-[58px] mt-3.5 text-[13px] font-medium text-[#A9AD9F] lg:hidden">{GROUPS[group]}</p>

          <div className="flex-1 pt-[34px] lg:max-w-[760px] lg:pt-12">
            <div key={step} ref={heading} className="ob-q relative flex flex-col gap-[22px]">
              {step === 0 ? (
                <>
                  <Art src="ob-radar" className="-top-1.5 right-0 h-[70px] w-[70px]" />
                  <Title top="What should">we call you?</Title>
                  <label className="flex flex-col gap-2 lg:max-w-[560px]">
                    <span className="sr-only">Name</span>
                    <input
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setNameError(false);
                      }}
                      placeholder="Your name"
                      autoComplete="given-name"
                      maxLength={80}
                      aria-invalid={nameError || undefined}
                      aria-describedby={nameError ? "ob-name-error" : undefined}
                      className="h-[68px] rounded-[22px] border-[1.5px] border-[#33372D] bg-[#1E211B] px-[22px] text-[26px] font-light tracking-[-0.01em] text-white placeholder:text-white/35"
                    />
                    {nameError ? <span id="ob-name-error" role="alert" className="text-[13px] text-[#F0A08A]">Add a name to go on.</span> : null}
                  </label>
                  <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
                    <legend className="pb-2.5 text-[13px] font-medium text-[#A9AD9F]">You swing</legend>
                    <div className="ob-opts grid grid-cols-2 gap-2 lg:max-w-[560px] lg:gap-2.5">
                      {(["right", "left"] as const).map((h) => (
                        <button
                          key={h}
                          type="button"
                          aria-pressed={hand === h}
                          onClick={() => setHand(h)}
                          className={`flex h-24 flex-col items-start justify-between rounded-3xl px-[18px] py-4 lg:h-[120px] lg:rounded-[26px] ${pick(hand === h)}`}
                        >
                          <span className={`text-[34px] leading-none ${em}`}>{h === "right" ? "Right" : "Left"}</span>
                          <span className="text-[14px] font-medium">handed</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <Art src="ob-medal" className="right-2.5 top-1 h-[94px] w-14" />
                  <Title top="Your handicap">index</Title>
                  <div className="rounded-[30px] bg-white p-[18px] text-[#141612] lg:max-w-[640px]">
                    <Stepper
                      label="Handicap"
                      down={() => setHcp((h) => (h === null ? 18 : clamp(Math.round((h - 0.1) * 10) / 10, -10, 54)))}
                      up={() => setHcp((h) => (h === null ? 18 : clamp(Math.round((h + 0.1) * 10) / 10, -10, 54)))}
                    >
                      <span className={`text-[92px] font-light leading-none tracking-[-0.04em] ${hcp === null ? "text-[#B8BAB2]" : ""}`}>
                        {hcp === null ? "—" : hcp.toFixed(1)}
                      </span>
                    </Stepper>
                  </div>
                  <div className="ob-opts flex flex-wrap gap-2">
                    {([null, 5, 10, 18, 28] as const).map((v) => (
                      <button
                        key={v ?? "none"}
                        type="button"
                        aria-pressed={hcp === v}
                        onClick={() => setHcp(v)}
                        className={`h-11 rounded-full px-4 text-[14px] font-medium ${pick(hcp === v)}`}
                      >
                        {v === null ? "Don't have one" : v}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <Art src="ob-shoe" className="-top-1 right-0 h-[62px] w-[100px]" />
                  <Title top="How long have">you played?</Title>
                  <div role="radiogroup" aria-label="Experience" className="ob-opts flex flex-col gap-2 lg:max-w-[640px]">
                    {LEVELS.map(([id, label, sub], i) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={level === id}
                        onClick={() => choose(() => setLevel(id))}
                        className={`flex h-[76px] items-center justify-between rounded-[22px] px-5 text-left ${pick(level === id)}`}
                      >
                        <span className="flex flex-col gap-[3px]">
                          <span className="text-[20px] font-medium tracking-[-0.01em]">{label}</span>
                          <span className="text-[13px] opacity-70">{sub}</span>
                        </span>
                        <span aria-hidden className="flex h-[22px] items-end gap-[3px]">
                          {[7, 12, 17, 22].map((h, bar) => (
                            <span key={h} className="w-[5px] rounded-[2px] bg-current" style={{ height: h, opacity: bar <= i ? 1 : 0.25 }} />
                          ))}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {step === 3 ? (
                <>
                  <Art src="ob-green" className="-top-1.5 right-0 h-[72px] w-[100px]" />
                  <Title top="You usually">shoot about</Title>
                  <div className="flex flex-col gap-3.5 rounded-[30px] bg-white p-[18px] text-[#141612] lg:max-w-[640px]">
                    <Stepper
                      label="Usual score"
                      down={() => setScore((s) => clamp((s ?? 91) - 1, 50, 200))}
                      up={() => setScore((s) => clamp((s ?? 89) + 1, 50, 200))}
                    >
                      <span className={`text-[104px] font-light leading-none tracking-[-0.04em] ${score === null ? "text-[#B8BAB2]" : ""}`}>{score ?? "—"}</span>
                    </Stepper>
                    <p className="m-0 text-center text-[13px] text-[#62665E]">for 18 holes</p>
                  </div>
                  <div className="ob-opts grid grid-cols-4 gap-2 lg:max-w-[640px]">
                    {[72, 80, 90, 100].map((v) => (
                      <button key={v} type="button" aria-pressed={score === v} onClick={() => setScore(v)} className={`h-12 rounded-full text-[15px] font-medium ${pick(score === v)}`}>
                        {v === 100 ? "100+" : v}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {step === 4 ? (
                <>
                  <Title top="Your driver">goes about</Title>
                  <div className="relative h-[330px] overflow-hidden rounded-[30px] bg-[#1F2A19] lg:max-w-[640px]">
                    <img className="ob-art absolute left-[30px] top-[18px] h-[190px] w-[150px] object-contain" src="/landing/ob-driver.png" alt="" aria-hidden />
                    <img className="ob-art absolute right-9 top-10 h-[176px] w-[110px] object-contain" src="/landing/ob-tee.png" alt="" aria-hidden />
                    <div className="absolute inset-x-[18px] bottom-[18px] rounded-3xl bg-white p-3.5 text-[#141612]">
                      <Stepper
                        small
                        label="Driver distance in yards"
                        down={() => setDrive((d) => clamp((d ?? 235) - 5, 80, 400))}
                        up={() => setDrive((d) => clamp((d ?? 225) + 5, 80, 400))}
                      >
                        <span className="flex items-baseline gap-1.5">
                          <span className={`text-[72px] font-light leading-none tracking-[-0.04em] ${drive === null ? "text-[#B8BAB2]" : ""}`}>{drive ?? "—"}</span>
                          <span className="text-[15px] text-[#62665E]">yd</span>
                        </span>
                      </Stepper>
                    </div>
                  </div>
                  <p className="m-0 text-[13px] text-[#A9AD9F]">Total distance, carry plus roll. A guess is fine.</p>
                </>
              ) : null}

              {step === 5 ? (
                <>
                  <Title top="Your ball">usually curves</Title>
                  <div role="radiogroup" aria-label="Typical ball flight" className="ob-opts grid grid-cols-2 gap-2 lg:max-w-[640px] lg:grid-cols-4">
                    {FLIGHTS.map(([id, label, path]) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={flight === id}
                        onClick={() => choose(() => setFlight(id))}
                        className={`flex h-[172px] flex-col items-start justify-between rounded-[26px] p-4 ${pick(flight === id)}`}
                      >
                        <svg width="100%" height="96" viewBox="0 0 140 96" fill="none" aria-hidden>
                          <path d={path} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={id === "unknown" ? "4 6" : undefined} />
                          <circle cx="70" cy="88" r="5" fill="currentColor" />
                          <path d="M70 4v14" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
                        </svg>
                        <span className={`text-[30px] leading-none ${em}`}>{label}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {step === 6 ? (
                <>
                  <Title top="When you miss,">where does it go?</Title>
                  <div role="radiogroup" aria-label="Common miss" className="relative h-[330px] overflow-hidden rounded-[30px] bg-[#1F2A19] lg:h-[360px] lg:max-w-[640px]">
                    <div aria-hidden className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-dashed border-white/20" />
                    <div aria-hidden className="absolute left-1/2 top-1/2 h-[190px] w-[190px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white/15 bg-[#2B3A1F]" />
                    <img src="/landing/ob-target.png" alt="" aria-hidden className="absolute left-1/2 top-1/2 -ml-20 -mt-[92px] h-[158px] w-40 object-contain" />
                    {MISSES.map(([id, label, x, y]) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={miss === id}
                        onClick={() => choose(() => setMiss(id))}
                        style={{ left: x, top: y }}
                        className={`absolute h-11 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold text-[#141612] ${miss === id ? "bg-[#E8C547]" : "bg-white"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-pressed={miss === null}
                    onClick={() => choose(() => setMiss(null))}
                    className={`h-11 self-start rounded-full border-[1.5px] border-dashed border-[#5A5F52] px-[18px] text-[14px] font-medium ${
                      miss === null ? "bg-[#E8C547] text-[#141612]" : "text-[#D6D9CE]"
                    }`}
                  >
                    Not sure yet
                  </button>
                </>
              ) : null}

              {step === 7 ? (
                <>
                  <Art src="ob-trophy" className="right-1.5 top-0 h-[100px] w-[76px]" />
                  <Title top="This season,">you want to</Title>
                  <div role="radiogroup" aria-label="Main goal" className="ob-opts flex flex-wrap gap-2 pr-0 lg:max-w-[700px]">
                    {GOALS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={goal === id}
                        onClick={() => choose(() => setGoal(id))}
                        className={`h-[52px] rounded-full px-[18px] text-[15px] font-medium ${pick(goal === id)}`}
                      >
                        {GOAL_WORDS[id]}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {step === 8 ? (
                <>
                  <Art src="ob-timer" className="right-0 top-1 h-[90px] w-20" />
                  <Title top="Time to">practice</Title>
                  {(
                    [
                      ["Days a week", [0, 1, 2, 3, 4, 5, 6, 7], days, setDays, "grid-cols-8 gap-[3px]"],
                      ["Minutes a session", MINUTES, mins, setMins, "grid-cols-3 gap-1.5 lg:grid-cols-6"],
                    ] as const
                  ).map(([legend, options, value, set, grid]) => (
                    <fieldset key={legend} className="m-0 flex flex-col gap-3 rounded-[28px] border-0 bg-white p-[18px] text-[#141612] lg:max-w-[640px]">
                      <legend className="float-left p-0 text-[13px] font-medium text-[#62665E]">{legend}</legend>
                      <div className={`ob-opts clear-both grid ${grid}`}>
                        {options.map((n) => (
                          <button key={n} type="button" aria-pressed={value === n} onClick={() => set(n)} className={`h-[52px] rounded-2xl text-[18px] font-medium ${pickLight(value === n)}`}>
                            {n}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                </>
              ) : null}

              {step === 9 ? (
                <>
                  <Art src="ob-hole" className="-right-1 -top-1.5 h-[70px] w-[116px]" />
                  <Title top="You can">practice at</Title>
                  <div className="ob-opts grid grid-cols-2 gap-2 lg:max-w-[640px] lg:grid-cols-3">
                    {PRACTICE_FACILITIES.map((id) => {
                      const on = places.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setPlaces((p) => toggle(p, id))}
                          className={`flex h-[104px] flex-col items-start justify-between rounded-3xl px-4 py-3.5 text-left ${on ? "bg-white text-[#141612]" : "bg-[#23271F] text-[#D6D9CE]"}`}
                        >
                          <span aria-hidden className={`flex h-[26px] w-[26px] items-center justify-center rounded-full border-[1.5px] border-current ${on ? "bg-[#E8C547]" : ""}`}>
                            {on ? (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#141612" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <path d="m5 12 5 5 9-10" />
                              </svg>
                            ) : null}
                          </span>
                          <span className="text-[17px] font-medium leading-[1.15]">{PLACES[id]}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}

              {step === 10 ? (
                <>
                  <Art src="iron" className="right-0 top-0 h-[120px] w-[70px]" />
                  <Title top="What's in">the bag?</Title>
                  <p className="-mt-2 text-[14px] text-[#A9AD9F]">{bag.length} clubs · tap to add or remove</p>
                  <div className="ob-opts flex flex-wrap gap-2 lg:max-w-[700px]">
                    {CLUBS.map((club) => (
                      <button
                        key={club}
                        type="button"
                        aria-pressed={bag.includes(club)}
                        onClick={() => setBag((b) => toggle(b, club))}
                        className={`h-12 rounded-full px-4 text-[15px] font-medium ${pick(bag.includes(club))}`}
                      >
                        {CLUB_LABELS[club]}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {step === LAST ? (
                <>
                  <Title top="Nice to meet you,">{shownName}.</Title>
                  <section aria-label="Your player card" className="ob-card relative flex flex-col gap-4 overflow-hidden rounded-[32px] bg-white p-[22px] text-[#141612] lg:max-w-[640px]">
                    <img src="/landing/ob-crouch.png" alt="" aria-hidden className="absolute right-2.5 top-2.5 h-[124px] w-[92px] object-contain" />
                    <span className="inline-flex h-[30px] items-center self-start rounded-full bg-[#F2F1EC] px-3 text-[12px] font-semibold">
                      {LEVELS.find(([id]) => id === level)![1]} · {hand === "right" ? "Right-handed" : "Left-handed"}
                    </span>
                    <div className="flex flex-col gap-0.5 pr-24">
                      <span className="text-[13px] text-[#62665E]">Main goal</span>
                      <span className={`text-[34px] leading-none ${em}`}>{GOAL_WORDS[goal]}</span>
                    </div>
                    <dl className="m-0 grid grid-cols-3 gap-2">
                      {(
                        [
                          ["Handicap", hcp === null ? "—" : hcp.toFixed(1), true],
                          ["Usual score", score ?? "—", true],
                          ["Driver, yd", drive ?? "—", true],
                          ["Ball flight", flightName, false],
                          ["Usual miss", missName, false],
                          ["Practice", `${days}× · ${mins}m`, false],
                        ] as const
                      ).map(([label, value, big]) => (
                        <div key={label} className="flex flex-col-reverse justify-end gap-0.5 rounded-[18px] bg-[#F4F3EF] p-3">
                          <dt className="text-[11.5px] text-[#62665E]">{label}</dt>
                          <dd className={`m-0 ${big ? "text-[26px] font-light tracking-[-0.02em]" : "text-[18px] font-medium"}`}>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  <button
                    type="button"
                    onClick={() => go(0)}
                    className="h-11 self-center px-3 text-[14px] text-[#B4B8AB] underline underline-offset-[3px] lg:self-start lg:px-1"
                  >
                    Change an answer
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#141612] from-60% to-transparent px-5 pb-[max(30px,env(safe-area-inset-bottom))] pt-8 lg:static lg:flex lg:items-center lg:justify-between lg:gap-4 lg:bg-none lg:p-0 lg:pt-7">
            {serverError ? (
              <p role="alert" className="mb-3 text-[14px] text-[#F0A08A] lg:order-first lg:mb-0">
                {serverError}
              </p>
            ) : null}
            <button
              type="button"
              onClick={skip}
              className={`hidden h-12 px-1 text-[15px] font-medium text-[#B4B8AB] lg:block ${step === 0 || step === LAST ? "invisible" : ""}`}
            >
              Skip this question
            </button>
            {step < LAST ? (
              // Keyed apart from the submit button below: if React reused this element, the click that
              // reaches the card would flip it to type="submit" mid-click and save the profile.
              <button
                key="next"
                type="button"
                onClick={() => go(step + 1)}
                className="flex h-[58px] w-full items-center justify-center gap-2.5 rounded-full bg-white text-[16px] font-semibold text-[#141612] lg:h-[60px] lg:w-auto lg:pl-[34px] lg:pr-[30px]"
              >
                Continue
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            ) : (
              <button
                key="save"
                type="submit"
                disabled={pending}
                className="flex h-[58px] w-full items-center justify-center rounded-full bg-[#E8C547] text-[16px] font-semibold text-[#141612] disabled:opacity-70 lg:h-[60px] lg:w-auto lg:px-[34px]"
              >
                {pending ? "Saving…" : "Start practicing"}
              </button>
            )}
          </div>
        </main>
      </div>
    </form>
  );
}
