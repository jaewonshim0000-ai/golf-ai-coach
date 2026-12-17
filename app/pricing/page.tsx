import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, LocateFixed, Sparkles } from "lucide-react";

import { AppStorePrice, AppStoreTerms } from "@/components/billing/app-store";
import { ManageBillingButton, PlanTable, UpgradeButton } from "@/components/billing/plan";
import { ButtonLink, Card, InkCard, RoundButton, ScreenTitle, StatCircle, TopBar } from "@/components/ui/primitives";
import { ASK_PER_DAY, LIMITS, PLAN_NAMES, type Billing, type PaidPlan, type Plan, type Price } from "@/lib/billing/plans";
import { planPrices } from "@/lib/billing/stripe";
import * as repo from "@/lib/db/repo";

export const metadata: Metadata = {
  title: "Pricing",
  description: "GolfDoc is free to start. Premium adds more swing analyses and rounds and the full strokes-gained breakdown; Pro adds drills designed for you.",
};

/** Question, answer, and the iPhone app's answer where paying differs there (App Store, not Stripe). */
const FAQ: [question: string, answer: string, iphone?: string][] = [
  [
    "What is strokes gained?",
    "A way of scoring every shot against how a benchmark golfer would do from the same spot. A drive that leaves you better placed than a 10 handicap would be gains strokes; a three-putt loses them. Added up by club, distance and part of the game, it shows where your strokes really go.",
  ],
  [
    "What counts as a swing analysis?",
    "Each new swing or reference clip you add. Looking at a swing again is free, and deleting one does not give it back.",
  ],
  [
    "When do allowances reset?",
    "Swing analyses and rounds on the 1st of each month, AI coach answers at midnight. Both in UTC.",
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

/** The plan's headline numbers as the design's stat circles. */
function Numbers({ plan, tone }: { plan: Plan; tone: "stone" | "white" }) {
  const rounds = LIMITS[plan].round;
  return (
    <div className="grid grid-cols-3 gap-2">
      <StatCircle tone={tone} value={LIMITS[plan].swing} label="Swings a month" />
      <StatCircle tone={tone} value={rounds ?? "∞"} label="Rounds a month" />
      <StatCircle tone={tone} value={ASK_PER_DAY[plan]} label="AI answers a day" />
    </div>
  );
}

/** A Pro feature on its way, shown apart so it never reads as something you can use today. */
function ComingSoon() {
  return (
    <Card className="flex items-start gap-3 p-5">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg-muted">
        <LocateFixed className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <p className="flex flex-col gap-0.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-fg-subtle">Coming soon · Pro</span>
        <span className="text-[14px] font-bold">On-course GPS</span>
        <span className="text-[12px] leading-snug text-fg-muted">
          A map of each hole with live yardages to the front, middle and back of the green, and to the bunkers and water in
          play.
        </span>
      </p>
    </Card>
  );
}

const current = "dsp flex h-14 items-center justify-center rounded-full text-[13px]";

/** The website's Stripe price, or in the iPhone app the App Store's own price for the player's country. */
function PriceLine({ plan, price, dark }: { plan: PaidPlan; price: Price | null; dark?: boolean }) {
  const per = dark ? "text-[14px] text-white/70" : "text-[14px] text-fg-muted";
  return (
    <p className="flex items-baseline gap-2">
      <span className="stripe-only font-display text-[44px] leading-none">{price?.amount ?? "Monthly"}</span>
      {price ? <span className={`stripe-only ${per}`}>a {price.interval}</span> : null}
      <AppStorePrice plan={plan} className="font-display text-[44px] leading-none" />
      <span className={`ios-only ${per}`}>a month</span>
    </p>
  );
}

/** The paid card's button for this visitor: sign up, upgrade, switch, or their own plan. */
function PaidAction({ target, billing, dark }: { target: PaidPlan; billing: Billing | null; dark?: boolean }) {
  const note = dark ? "text-center text-[12px] text-white/60" : "text-center text-[12px] text-fg-muted";
  if (!billing) {
    return (
      <>
        <ButtonLink href={`/signup?plan=${target}`} size="lg">Get started</ButtonLink>
        <p className={note}>Create your account and set up your profile, and you&apos;ll land back here to upgrade.</p>
      </>
    );
  }
  if (billing.plan === target) {
    return (
      <>
        <p className={`${current} ${dark ? "bg-white/10 text-white/80" : "bg-surface-2 text-fg-muted"}`}>Your plan</p>
        {billing.comp ? null : <ManageBillingButton size="lg" variant={dark ? "onHeroSolid" : "secondary"} appStore={billing.appStore} />}
      </>
    );
  }
  // Pro players move down in Manage billing; comp testers have no billing to change.
  if (billing.comp || (billing.plan === "pro" && target === "premium")) return null;
  return (
    <>
      <UpgradeButton size="lg" plan={target} />
      <p className={`stripe-only ${note}`}>
        {billing.plan === "free"
          ? "Renews every month until you cancel. Cancel any time in Profile → Manage billing."
          : "Starts now. Stripe shows the difference for this month before you confirm."}
      </p>
    </>
  );
}

export default async function PricingPage() {
  const user = await repo.currentUser();
  const [prices, billing] = await Promise.all([planPrices(), user ? repo.getBilling(user.id) : null]);
  const plan = billing?.plan ?? null;

  return (
    <main className="mx-auto flex min-h-svh max-w-4xl flex-col gap-5 bg-bg px-5 pb-16 pt-4">
      <TopBar
        left={
          <RoundButton href="/" label="Back">
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </RoundButton>
        }
      />
      <div className="flex flex-col gap-2.5">
        <ScreenTitle>Plans</ScreenTitle>
        <p className="text-[15px] leading-relaxed text-fg-muted">
          Start free. Go Premium for more swings and rounds and the full strokes-gained picture, or Pro for the most of
          everything and drills the coach designs just for you.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card className="flex flex-col gap-5 p-5">
          <div className="flex flex-col gap-1.5">
            <h2 className="dsp text-[12px] tracking-[0.1em] text-fg-muted">Free</h2>
            <p className="font-display text-[44px] leading-none">$0</p>
            <p className="text-[13px] text-fg-muted">To try the coach on a few swings and rounds.</p>
          </div>
          <Numbers plan="free" tone="stone" />
          <div className="mt-auto">
            {plan === null ? (
              <ButtonLink href="/signup" variant="secondary" size="lg">Start free</ButtonLink>
            ) : plan === "free" ? (
              <p className={`${current} bg-surface-2 text-fg-muted`}>Your plan</p>
            ) : null}
          </div>
        </Card>

        <Card className="flex flex-col gap-5 p-5">
          <div className="flex flex-col gap-1.5">
            <h2 className="dsp text-[12px] tracking-[0.1em] text-accent">{PLAN_NAMES.premium}</h2>
            <PriceLine plan="premium" price={prices.premium} />
            <p className="text-[13px] text-fg-muted">For players who practice and play every week. Strokes gained included.</p>
          </div>
          <Numbers plan="premium" tone="stone" />
          <div className="mt-auto flex flex-col gap-2.5">
            <PaidAction target="premium" billing={billing} />
          </div>
        </Card>

        <InkCard className="flex flex-col gap-5 p-5">
          <div className="flex flex-col gap-1.5">
            <h2 className="dsp text-[12px] tracking-[0.1em] text-gold">{PLAN_NAMES.pro}</h2>
            <PriceLine plan="pro" price={prices.pro} dark />
            <p className="text-[13px] text-white/70">Everything in Premium, the most of it, and a coach that designs drills for you.</p>
          </div>
          <Numbers plan="pro" tone="white" />
          <ul className="flex flex-col gap-2 text-[13px] leading-snug">
            <li className="flex gap-2">
              <Sparkles aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
              <span>
                <strong>Personal drills.</strong> <span className="text-white/70">{LIMITS.pro.drill} a month, written from your own data and what you ask for.</span>
              </span>
            </li>
            <li className="flex gap-2">
              <LocateFixed aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/60" />
              <span>
                <strong>On-course GPS.</strong> <span className="text-white/70">Coming soon.</span>
              </span>
            </li>
          </ul>
          <div className="mt-auto flex flex-col gap-2.5">
            <PaidAction target="pro" billing={billing} dark />
          </div>
        </InkCard>
      </div>

      {billing && billing.plan !== "pro" && !billing.comp ? <AppStoreTerms /> : null}

      <ComingSoon />

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="dsp text-[22px] leading-none">Compare plans</h2>
        <PlanTable />
      </Card>
      <section className="flex flex-col gap-3">
        <h2 className="dsp text-[22px] leading-none">Questions</h2>
        <dl className="flex flex-col gap-4 text-[15px] leading-relaxed">
          {FAQ.map(([question, answer, iphone]) => (
            <div key={question}>
              <dt className="font-semibold">{question}</dt>
              <dd className="text-fg-muted">
                {iphone ? (
                  <>
                    <span className="stripe-only">{answer}</span>
                    <span className="ios-only">{iphone}</span>
                  </>
                ) : (
                  answer
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="border-t border-border pt-4 text-[13px] text-fg-muted">
        Plans are covered by our{" "}
        <Link href="/terms" className="font-semibold text-accent underline underline-offset-2">Terms of service</Link> and{" "}
        <Link href="/privacy" className="font-semibold text-accent underline underline-offset-2">Privacy policy</Link>.
      </p>
    </main>
  );
}
