/* eslint-disable @next/next/no-img-element -- the art is static, pre-sized PNGs in /public/landing */
import type { Metadata } from "next";
import Link from "next/link";

import { AppStorePrice, AppStoreTerms } from "@/components/billing/app-store";
import { ManageBillingButton, UpgradeButton } from "@/components/billing/plan";
import { serif } from "@/components/landing/fonts";
import "@/components/landing/landing.css";
import {
  ASK_PER_DAY,
  FEATURES,
  LIMITS,
  PLAN_NAMES,
  PLANS,
  hasStrokesGained,
  isPro,
  type Billing,
  type PaidPlan,
  type Plan,
  type Price,
} from "@/lib/billing/plans";
import { planPrices } from "@/lib/billing/stripe";
import * as repo from "@/lib/db/repo";

export const metadata: Metadata = {
  title: "Pricing",
  description: "GolfDoc is free to start. Premium adds more swing analyses and rounds and the full strokes-gained breakdown; Pro adds drills designed for you.",
};

/** Question, answer, and the iPhone app's answer where paying differs there (App Store, not Stripe). */
const FAQ: [question: string, answer: string, iphone?: string][] = [
  [
    "What counts as a swing analysis?",
    "Each new swing or reference clip you add. Looking at a swing again is free, and deleting one does not give it back.",
  ],
  [
    "When do allowances reset?",
    "Swing analyses and rounds on the 1st of each month, AI coach answers at midnight. Both in UTC.",
  ],
  [
    "What is strokes gained?",
    "A way of scoring every shot against how a benchmark golfer would do from the same spot. A drive that leaves you better placed than a 10 handicap would be gains strokes; a three-putt loses them. Added up by club, distance and part of the game, it shows where your strokes really go.",
  ],
  [
    "Can I cancel?",
    "Any time, from Profile → Manage billing. You keep your plan until the end of the month you paid for, then go back to Free with all your data.",
    "Any time, in Settings → your name → Subscriptions on your iPhone. You keep your plan until the end of the month you paid for, then go back to Free with all your data.",
  ],
  [
    "How do I pay?",
    "By card, through Stripe. Premium and Pro are billed monthly in advance, plus any tax that applies. We never see your card number.",
    "Through your Apple ID, like any App Store purchase. Premium and Pro are billed monthly in advance. We never see your payment details.",
  ],
  [
    "What is a personal drill?",
    "A drill the AI coach designs for you alone, in Pro. It reads your rounds, swings, practice results and notes, plus whatever you ask for (\u201cten minutes, at home, for my slice\u201d), and writes a new drill with steps, a score to beat and ways to make it easier or harder. You can ask it to change any drill until it fits. Each new drill or change uses one of your 20 a month.",
  ],
  [
    "Can I move from Premium to Pro?",
    "Yes, from Profile → Plan. The change is immediate, and Stripe shows any charge or credit for the rest of the month before you confirm.",
    "Yes, from Profile → Plan. The change is immediate, and Apple refunds the unused part of your Premium month.",
  ],
];

const em = "font-[family-name:var(--font-serif)] italic font-normal";
const pill = "flex h-[60px] items-center justify-center rounded-full text-[16px] font-semibold";

/** Each card's look: Free on white, the paid plans on dark green. */
const LOOK = {
  free: { card: "bg-white text-[#141612]", muted: "text-[#62665E]", row: "bg-[#F4F3EF]", icon: "bg-white", badge: "bg-[#F2F1EC]", name: "" },
  premium: { card: "bg-[#23271F]", muted: "text-[#B4B8AB]", row: "bg-[#2E3328]", icon: "bg-[#ECE9E0]", badge: "bg-[#E8C547] text-[#141612]", name: "text-[#E8C547]" },
  pro: { card: "bg-[#1F2A19]", muted: "text-[#B4B8AB]", row: "bg-white/[0.07]", icon: "bg-[#ECE9E0]", badge: "bg-white text-[#141612]", name: "text-[#E8C547]" },
} satisfies Record<Plan, Record<string, string>>;

const BADGE: Record<Plan, string> = { free: "To try the coach", premium: "For weekly players", pro: "For the most of everything" };

/** The plan's allowances as the design's rows: big number, words, picture. A dash marks what the plan doesn't have. */
function rows(plan: Plan): { value: string | number | null; label: string; art: string; size: string }[] {
  const rounds = LIMITS[plan].round;
  return [
    { value: LIMITS[plan].swing, label: "swing analyses a month", art: "skeleton", size: "h-[42px] w-[30px]" },
    { value: rounds ?? "Unlimited", label: rounds === null ? "rounds" : "rounds a month", art: "course", size: "h-[42px] w-8" },
    { value: ASK_PER_DAY[plan], label: "coach answers a day", art: "coach", size: "h-[26px] w-[42px]" },
    hasStrokesGained(plan)
      ? { value: "Strokes gained", label: "by club and distance", art: "trend", size: "h-[30px] w-[42px]" }
      : { value: null, label: "Strokes gained not included", art: "trend", size: "h-[30px] w-[42px]" },
    isPro(plan)
      ? { value: LIMITS.pro.drill, label: "personal drills a month", art: "cones", size: "h-[30px] w-[42px]" }
      : { value: null, label: "Personal drills not included", art: "cones", size: "h-[30px] w-[42px]" },
  ];
}

/** The website's Stripe price, or in the iPhone app the App Store's own price for the player's country. */
function PriceLine({ plan, price }: { plan: PaidPlan; price: Price | null }) {
  const big = "text-[56px] font-light leading-none tracking-[-0.03em] lg:text-[64px]";
  return (
    <p className="m-0 flex flex-wrap items-baseline gap-x-2.5">
      <span className={`stripe-only ${big}`}>{price?.amount ?? "Monthly"}</span>
      {price ? <span className="stripe-only text-[15px] text-[#B4B8AB]">a {price.interval} · cancel any time</span> : null}
      <AppStorePrice plan={plan} className={big} />
      <span className="ios-only text-[15px] text-[#B4B8AB]">a month · cancel any time</span>
    </p>
  );
}

/** The card's button for this visitor: sign up, upgrade, switch, or their own plan. */
function Action({ plan, billing }: { plan: Plan; billing: Billing | null }) {
  const paid = plan !== "free";
  if (!billing) {
    return (
      <div className="mt-auto flex flex-col gap-2.5">
        <Link
          href={paid ? `/signup?plan=${plan}` : "/signup"}
          className={`${pill} ${paid ? "bg-[#E8C547] text-[#141612]" : "bg-[#141612] text-white"}`}
        >
          {paid ? `Go ${PLAN_NAMES[plan]}` : "Start free"}
        </Link>
        {paid ? (
          <p className="text-center text-[12px] text-white/60">Create your account and you&apos;ll land back here to upgrade.</p>
        ) : null}
      </div>
    );
  }
  if (billing.plan === plan) {
    return (
      <div className="mt-auto flex flex-col gap-2.5">
        <p className={`${pill} ${paid ? "bg-white/10 text-white/80" : "bg-[#F4F3EF] text-[#62665E]"}`}>Your plan</p>
        {paid && !billing.comp ? <ManageBillingButton size="lg" variant="onHeroSolid" appStore={billing.appStore} /> : null}
      </div>
    );
  }
  // Nothing to buy on Free; Pro players move down in Manage billing; comp testers have no billing to change.
  if (!paid || billing.comp || (billing.plan === "pro" && plan === "premium")) return null;
  return (
    <div className="mt-auto flex flex-col gap-2.5">
      <UpgradeButton size="lg" plan={plan} variant="onHeroSolid" />
      <p className="stripe-only text-center text-[12px] text-white/60">
        {billing.plan === "free"
          ? "Renews every month until you cancel. Cancel any time in Profile → Manage billing."
          : "Starts now. Stripe shows the difference for this month before you confirm."}
      </p>
    </div>
  );
}

function PlanCard({ plan, price, billing }: { plan: Plan; price: Price | null; billing: Billing | null }) {
  const look = LOOK[plan];
  return (
    <article aria-labelledby={`pp-${plan}`} className={`relative flex flex-col gap-[26px] overflow-hidden rounded-[32px] px-5 pb-6 pt-8 lg:rounded-[40px] lg:px-7 lg:pb-8 lg:pt-10 ${look.card}`}>
      {plan === "free" ? (
        <img src="/landing/flag.png" alt="" aria-hidden className="absolute right-8 top-[34px] h-[140px] w-[70px] object-contain" />
      ) : (
        <img src={plan === "pro" ? "/landing/cones.png" : "/landing/trend.png"} alt="" aria-hidden className="absolute right-4 top-5 h-20 w-[110px] object-contain opacity-90" />
      )}
      <div className="relative flex flex-col gap-3.5">
        <span className={`inline-flex h-8 items-center self-start rounded-full px-3.5 text-[12px] font-bold ${look.badge}`}>{BADGE[plan]}</span>
        <h2 id={`pp-${plan}`} className={`mt-1.5 text-[72px] leading-[0.9] lg:text-[64px] xl:text-[72px] ${em} ${look.name}`}>
          {PLAN_NAMES[plan]}
        </h2>
        {plan === "free" ? (
          <p className="m-0 flex items-baseline gap-2.5">
            <span className="text-[56px] font-light leading-none tracking-[-0.03em] lg:text-[64px]">$0</span>
            <span className={`text-[15px] ${look.muted}`}>no card needed</span>
          </p>
        ) : (
          <PriceLine plan={plan} price={price} />
        )}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows(plan).map(({ value, label, art, size }) => (
          <li key={label} className={`pp-row flex min-h-20 items-center justify-between gap-3 rounded-3xl py-3 pl-[22px] pr-3 ${look.row}`}>
            <span className={`flex items-baseline gap-x-3 ${value === null ? "" : "flex-wrap"}`}>
              {value === null ? (
                <span aria-hidden className="text-[22px] text-[#8A8D84]">—</span>
              ) : (
                <span className={typeof value === "number" || value === "Unlimited" ? "text-[32px] font-light tracking-[-0.02em]" : "text-[22px] tracking-[-0.01em]"}>
                  {value}
                </span>
              )}
              <span className={`text-[15px] ${look.muted}`}>{label}</span>
            </span>
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] ${look.icon} ${value === null ? "opacity-45" : ""}`}>
              <img src={`/landing/${art}.png`} alt="" aria-hidden className={`${size} object-contain`} />
            </span>
          </li>
        ))}
      </ul>
      {plan === "pro" ? <p className={`-mt-3 text-[13px] ${look.muted}`}>On-course GPS is coming soon to Pro.</p> : null}
      <Action plan={plan} billing={billing} />
    </article>
  );
}

export default async function PricingPage() {
  const user = await repo.currentUser();
  const [prices, billing] = await Promise.all([planPrices(), user ? repo.getBilling(user.id) : null]);

  return (
    <div className={`pp min-h-svh bg-[#141612] px-3 pb-12 text-white lg:px-8 ${serif.variable}`}>
      <div className="mx-auto flex max-w-[1240px] flex-col gap-3 lg:gap-4">
        <nav aria-label="Main" className="flex h-24 items-center justify-between gap-6 px-3 pt-[env(safe-area-inset-top)] lg:px-0">
          <Link href="/" className="text-[22px] font-medium tracking-[0.02em]">GolfDoc</Link>
          <div className="hidden items-center gap-8 text-[15px] lg:flex">
            {([["Swing Lab", "/swing"], ["Practice", "/practice"], ["Rounds", "/rounds"], ["Stats", "/stats"]] as const).map(([label, href]) => (
              <Link key={href} href={href} className="text-[#B4B8AB] hover:text-white">{label}</Link>
            ))}
            <span aria-current="page" className="font-semibold">Pricing</span>
          </div>
          <div className="flex items-center gap-2.5 text-[15px]">
            {user ? (
              <Link href="/home" className="inline-flex h-11 items-center rounded-full bg-white px-5 font-semibold text-[#141612]">Open the app</Link>
            ) : (
              <>
                <Link href="/login" className="inline-flex h-11 items-center rounded-full border-[1.5px] border-white/35 px-5 font-medium">Sign in</Link>
                <Link href="/signup" className="inline-flex h-11 items-center rounded-full bg-white px-5 font-semibold text-[#141612]">Get started</Link>
              </>
            )}
          </div>
        </nav>

        <header className="grid gap-3 lg:grid-cols-[7fr_5fr] lg:gap-4">
          <div className="pp-hero flex flex-col justify-end gap-[18px] rounded-[32px] bg-[#1F2A19] px-7 pb-10 pt-14 lg:min-h-[520px] lg:rounded-[40px] lg:px-14 lg:pb-14 lg:pt-16">
            <span className="inline-flex h-[34px] items-center self-start rounded-full bg-white/10 px-4 text-[13px] font-semibold text-[#DADDD2]">
              Plans &amp; pricing
            </span>
            <h1 className="m-0 flex flex-col font-normal">
              <span className={`text-[120px] leading-[0.8] tracking-[-0.025em] lg:text-[184px] ${em}`}>Plans</span>
              <span className="text-[32px] font-light leading-[1.1] tracking-[-0.02em] lg:text-[44px]">for every week of golf</span>
            </h1>
            <p className="m-0 max-w-[520px] text-[16px] leading-[1.55] text-white/70 lg:text-[18px]">
              Start free. Go Premium for more swings and rounds and the full strokes-gained picture, or Pro for the most of
              everything and drills the coach designs just for you. Cancel any time.
            </p>
          </div>
          <div className="relative h-[300px] overflow-hidden rounded-[32px] bg-[#ECE9E0] lg:h-auto lg:min-h-[520px] lg:rounded-[40px]">
            <img className="pp-art absolute left-[6%] top-[14%] h-[62%] w-[88%] object-contain" src="/landing/green.png" alt="" aria-hidden />
            <img className="pp-ball absolute left-[10%] top-[8%] h-16 w-16 object-contain lg:h-24 lg:w-24" src="/landing/ball.png" alt="" aria-hidden />
            <div className="absolute inset-x-5 bottom-5 flex items-center justify-between gap-3.5 rounded-[26px] bg-white px-[22px] py-[18px] text-[#141612]">
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] text-[#62665E]">Every plan includes</span>
                <span className="text-[17px] font-semibold">Every practice test, unlimited</span>
              </span>
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-[#F2F1EC]">
                <img src="/landing/target.png" alt="" aria-hidden className="h-[30px] w-10 object-contain" />
              </span>
            </div>
          </div>
        </header>

        <section aria-label="Plans" className="pp-plans grid gap-3 lg:grid-cols-3 lg:gap-4">
          {PLANS.map((plan) => (
            <PlanCard key={plan} plan={plan} price={plan === "free" ? null : prices[plan]} billing={billing} />
          ))}
        </section>

        {billing && billing.plan !== "pro" && !billing.comp ? (
          <div className="px-3">
            <AppStoreTerms dark />
          </div>
        ) : null}

        <section aria-labelledby="pp-cmp" className="flex flex-col gap-6 rounded-[32px] bg-white px-5 pb-8 pt-10 text-[#141612] lg:rounded-[40px] lg:px-10 lg:pb-9 lg:pt-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 id="pp-cmp" className="m-0 flex flex-col font-normal">
              <span className="text-[40px] leading-none tracking-[-0.03em] lg:text-[52px]">Side by side</span>
              <span className={`text-[44px] leading-none lg:text-[56px] ${em}`}>what changes</span>
            </h2>
            <p className="m-0 max-w-[360px] text-[15px] leading-[1.55] text-[#62665E]">
              Allowances reset on the 1st of each month; coach answers reset at midnight. Both in UTC.
            </p>
          </div>
          <div className="-mx-2 overflow-x-auto px-2">
            <table className="w-full border-separate border-spacing-y-2 text-left text-[13px] sm:min-w-[560px] sm:text-[15px] lg:text-[16px]">
              <thead>
                <tr className="text-[13px] text-[#62665E]">
                  <th scope="col" className="pb-1 pl-3 font-medium sm:pl-6">Feature</th>
                  {PLANS.map((plan) => (
                    <th key={plan} scope="col" className={`w-[22%] pb-1 sm:w-[20%] ${plan === "free" ? "font-medium" : "font-semibold text-[#3F5A1A]"}`}>
                      {PLAN_NAMES[plan]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((feature) => (
                  <tr key={feature.label}>
                    <th scope="row" className="rounded-l-[18px] bg-[#F4F3EF] py-4 pl-3 pr-2 font-medium leading-snug sm:rounded-l-[22px] sm:py-[22px] sm:pl-6">{feature.label}</th>
                    {PLANS.map((plan, i) => (
                      <td
                        key={plan}
                        className={`bg-[#F4F3EF] pr-2 leading-snug ${i === PLANS.length - 1 ? "rounded-r-[18px] sm:rounded-r-[22px]" : ""} ${plan === "free" ? "text-[#62665E]" : "font-bold"}`}
                      >
                        {feature[plan] ?? (
                          <>
                            <span aria-hidden className="font-normal text-[#8A8D84]">—</span>
                            <span className="sr-only">Not included</span>
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="pp-sg" className="grid gap-3 lg:grid-cols-[5fr_7fr] lg:gap-4">
          <div className="flex flex-col justify-center gap-4 rounded-[32px] bg-[#23271F] px-6 py-10 lg:rounded-[40px] lg:px-10 lg:py-12">
            <span className="text-[13px] font-semibold text-[#A9AD9F]">In Premium and Pro</span>
            <h2 id="pp-sg" className="m-0 flex flex-col font-normal">
              <span className="text-[38px] leading-[1.02] tracking-[-0.03em] lg:text-[48px]">See where shots</span>
              <span className={`text-[44px] leading-none text-[#E8C547] lg:text-[56px] ${em}`}>are won and lost</span>
            </h2>
            <p className="m-0 text-[16px] leading-[1.55] text-[#B4B8AB]">
              Strokes gained by club and distance, from the rounds you log shot by shot. The coach reads it too, so its advice
              points at the part of your game costing the most.
            </p>
          </div>
          <div className="relative min-h-[320px] overflow-hidden rounded-[32px] bg-[repeating-linear-gradient(90deg,#191C15_0px,#191C15_16px,#33392C_16px,#33392C_24px)] lg:min-h-[420px] lg:rounded-[40px]">
            <div className="absolute inset-x-[8%] top-[12%] h-[62%] overflow-hidden rounded-lg border-8 border-[#ECE9E0] bg-[#2B3A1F]">
              <img src="/landing/putting-lane.png" alt="" aria-hidden className="absolute right-[6%] top-[8%] h-[84%] w-[44%] object-contain" />
              <img src="/landing/iron.png" alt="" aria-hidden className="absolute left-[36%] top-[10%] hidden h-[80%] w-[18%] object-contain sm:block" />
              <span className="absolute left-4 top-6 max-w-[150px] bg-[#5C7A2A] px-2.5 py-2 text-[13px] font-semibold leading-[1.3] lg:left-6 lg:top-[30px] lg:text-[14px]">
                Off the tee, approach, around the green, putting
              </span>
              <span className="absolute bottom-4 left-4 bg-[#ECE9E0] px-2 py-1 text-[11px] font-bold tracking-[0.04em] text-[#23271F] lg:bottom-5 lg:left-6">
                GOLFDOC
              </span>
            </div>
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-[18%] bg-[#D9D6CD]" />
          </div>
        </section>

        <section aria-labelledby="pp-faq" className="flex flex-col gap-7 rounded-[32px] bg-white px-5 pb-8 pt-10 text-[#141612] lg:rounded-[40px] lg:px-10 lg:pb-10 lg:pt-12">
          <h2 id="pp-faq" className="m-0 text-[40px] font-normal leading-none tracking-[-0.03em] lg:text-[52px]">Questions</h2>
          <div className="grid items-start gap-2 lg:grid-cols-2">
            {FAQ.map(([question, answer, iphone], i) => (
              <details key={question} open={i < 2} className="rounded-3xl bg-[#F4F3EF] px-[26px] py-6">
                <summary className="flex items-center justify-between gap-3 text-[17px] font-semibold lg:text-[18px]">
                  {question}
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </summary>
                <p className="mt-3 text-[15px] leading-[1.55] text-[#62665E]">
                  {iphone ? (
                    <>
                      <span className="stripe-only">{answer}</span>
                      <span className="ios-only">{iphone}</span>
                    </>
                  ) : (
                    answer
                  )}
                </p>
              </details>
            ))}
          </div>
        </section>

        <footer className="grid items-end gap-8 px-3 pb-[env(safe-area-inset-bottom)] pt-12 lg:grid-cols-[1fr_auto] lg:px-4 lg:pt-16">
          <div className="flex flex-col gap-[22px]">
            <h2 className="m-0 flex flex-wrap items-baseline gap-x-[18px] font-normal">
              <span className={`text-[88px] leading-[0.85] lg:text-[120px] ${em}`}>Free</span>
              <span className="text-[40px] font-light leading-none tracking-[-0.03em] lg:text-[52px]">to start.</span>
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {user ? (
                <Link href="/home" className="inline-flex h-[60px] items-center rounded-full bg-white px-8 text-[16px] font-semibold text-[#141612]">
                  Back to the app
                </Link>
              ) : (
                <>
                  <Link href="/signup" className="inline-flex h-[60px] items-center rounded-full bg-white px-8 text-[16px] font-semibold text-[#141612]">
                    Get started
                  </Link>
                  <Link href="/login" className="inline-flex h-[60px] items-center rounded-full border-[1.5px] border-white/50 px-8 text-[16px] font-medium">
                    Sign in
                  </Link>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[14px] text-[#A9AD9F]">
              Plans are covered by our{" "}
              <Link href="/terms" className="underline underline-offset-2 hover:text-[#E8C547]">Terms of service</Link> and{" "}
              <Link href="/privacy" className="underline underline-offset-2 hover:text-[#E8C547]">Privacy policy</Link>.
            </p>
          </div>
          <img src="/landing/green-small.png" alt="" aria-hidden className="hidden h-[180px] w-[220px] object-contain lg:block" />
        </footer>
      </div>
    </div>
  );
}
