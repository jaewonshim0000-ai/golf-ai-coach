/**
 * What each plan allows per calendar month (UTC); null is unlimited. A
 * "drill" is a personal drill the AI coach writes, or a change to one. The
 * database enforces the same numbers in 0015_pro_plan.sql, and
 * migrations.test.ts checks the two agree.
 */
export const LIMITS = {
  free: { swing: 3, round: 4, drill: 0 },
  premium: { swing: 40, round: 20, drill: 0 },
  pro: { swing: 120, round: null, drill: 20 },
} as const;

export type Plan = keyof typeof LIMITS;
export type PaidPlan = Exclude<Plan, "free">;
export type Metered = keyof (typeof LIMITS)["free"];

export const PLANS = Object.keys(LIMITS) as Plan[];
export const PLAN_NAMES: Record<Plan, string> = { free: "Free", premium: "Premium", pro: "Pro" };

/** Strokes gained comes with every paid plan. */
export const hasStrokesGained = (plan: Plan) => plan !== "free";
/** Personal drills are Pro's own. */
export const isPro = (plan: Plan) => plan === "pro";

/** SQLSTATE the usage trigger raises; its message is written for the player. */
export const LIMIT_ERROR = "GC402";

/**
 * Premium given rather than bought, e.g. to testers: a subscriptions row with
 * this customer prefix and no Stripe subscription, so the webhook never
 * touches it and there is no Stripe customer behind it.
 */
export const COMP_PREFIX = "comp_";

/**
 * A plan bought in the iPhone app with Apple In-App Purchase: the row's
 * customer is this prefix plus the player's id, and RevenueCat (not Stripe)
 * says whether it is paid. See lib/billing/appstore.ts.
 */
export const APPSTORE_PREFIX = "appstore_";

/** Whether a subscriptions row's customer is a real Stripe customer, not a comp or App Store row. */
export const stripeCustomer = (id: string) => !id.startsWith(COMP_PREFIX) && !id.startsWith(APPSTORE_PREFIX);

/**
 * The App Store product for each plan, one monthly auto-renewing subscription
 * each, in one subscription group (Pro ranked above Premium, so Apple handles
 * moving between them). Create them in App Store Connect with exactly these ids.
 */
export const APP_STORE_PRODUCTS: Record<"premium" | "pro", string> = {
  premium: "com.golfaicoach.premium.monthly",
  pro: "com.golfaicoach.pro.monthly",
};

/** GolfDoc's own App Store listing; the link without a country opens the visitor's own store. */
export const APP_STORE_ID = "6847488028";
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/** Where an iPhone player changes or cancels an App Store subscription. */
export const APP_STORE_MANAGE_URL = "https://apps.apple.com/account/subscriptions";

/** Whether a Stripe subscription status counts as paying. */
export const paying = (status: string | null | undefined) => status === "active" || status === "trialing";

/** Only a paid or trialing subscription unlocks a paid plan; which one is the subscription's price. */
export function planFor(status: string | null | undefined, plan: string | null | undefined = "premium"): Plan {
  if (!paying(status)) return "free";
  return plan === "pro" ? "pro" : "premium";
}

export type Billing = {
  plan: Plan;
  /** Stripe's subscription status; null before the first checkout. */
  status: string | null;
  /** When the paid period renews, or ends if cancelled. */
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** Premium given free (COMP_PREFIX): there is no Stripe billing to manage. */
  comp?: boolean;
  /** Bought in the iPhone app (APPSTORE_PREFIX): changed and cancelled in the App Store, not Stripe. */
  appStore?: boolean;
  used: Record<Metered, number>;
};

/** Uses left this month; null when the plan has no cap. */
export function remaining(billing: Billing, kind: Metered): number | null {
  const limit = LIMITS[billing.plan][kind];
  return limit === null ? null : Math.max(0, limit - billing.used[kind]);
}

/**
 * Shown when the allowance is used up; the usage trigger in 0015_pro_plan.sql
 * raises the same words, and migrations.test.ts checks every one.
 */
export function limitMessage(plan: Plan, kind: Metered): string {
  const limit = LIMITS[plan][kind];
  if (kind === "drill") {
    return limit === 0 ? "Personal drills come with Pro." : `You have made all ${limit} personal drills this month. More arrive on the 1st.`;
  }
  if (plan === "free") {
    return kind === "round"
      ? `You have used your ${limit} free rounds this month. Upgrade to Premium for ${LIMITS.premium.round} a month.`
      : `You have used your ${limit} free swing analyses this month. Upgrade to Premium for ${LIMITS.premium.swing} a month.`;
  }
  if (kind === "round") return `You have used all ${limit} rounds this month. Upgrade to Pro for unlimited rounds.`;
  return plan === "premium"
    ? `You have used all ${limit} swing analyses this month. Upgrade to Pro for ${LIMITS.pro.swing} a month.`
    : `You have used all ${limit} swing analyses this month. More arrive on the 1st.`;
}

/**
 * Ask Coach answers written by the model, per player per UTC day. Past these
 * the answer is rule-based. claim_ai_answer in 0015_pro_plan.sql enforces the
 * same numbers, and migrations.test.ts checks the two agree.
 */
export const ASK_PER_DAY = { free: 3, premium: 20, pro: 50 } as const satisfies Record<Plan, number>;

/** The plan above this one, for "Premium has …" and upgrade buttons; null at the top. */
export const NEXT_PLAN: Record<Plan, PaidPlan | null> = { free: "premium", premium: "pro", pro: null };

/** The note under a rule-based answer once the day's model answers are used. */
export function askLimitMessage(plan: Plan): string {
  const next = NEXT_PLAN[plan];
  return next
    ? `You've used today's ${ASK_PER_DAY[plan]} AI coach answers. ${PLAN_NAMES[next]} has ${ASK_PER_DAY[next]} a day`
    : `You've used today's ${ASK_PER_DAY[plan]} AI coach answers; more tomorrow`;
}

const perMonth = (limit: number | null) => (limit === null ? "Unlimited" : `${limit} a month`);

/** What each plan includes, row by row, for the pricing page and the upgrade popup. null: not included. */
export const FEATURES: ({ label: string } & Record<Plan, string | null>)[] = [
  { label: "Swing analyses", free: perMonth(LIMITS.free.swing), premium: perMonth(LIMITS.premium.swing), pro: perMonth(LIMITS.pro.swing) },
  { label: "Rounds", free: perMonth(LIMITS.free.round), premium: perMonth(LIMITS.premium.round), pro: perMonth(LIMITS.pro.round) },
  { label: "AI coach answers", free: `${ASK_PER_DAY.free} a day`, premium: `${ASK_PER_DAY.premium} a day`, pro: `${ASK_PER_DAY.pro} a day` },
  { label: "Strokes-gained breakdown", free: null, premium: "Included", pro: "Included" },
  { label: "Practice plans and tests", free: "Unlimited", premium: "Unlimited", pro: "Unlimited" },
  { label: "Personal drills, made for you", free: null, premium: null, pro: perMonth(LIMITS.pro.drill) },
];

/** A plan's price as Stripe charges it, ready to show: amount "$9.99", interval "month". */
export type Price = { amount: string; interval: string };
/** Each paid plan's price; null when billing or that plan is not set up. */
export type Prices = Record<PaidPlan, Price | null>;

/** "$9.99 a month"; before billing is set up there is no price to show. */
export function priceText(price: Price | null): string {
  return price ? `${price.amount} a ${price.interval}` : "Billed monthly";
}

/** Stripe amounts are in the currency's smallest unit: 999 usd is $9.99, 9900 krw is ₩9,900. */
export function formatPrice(unitAmount: number, currency: string): string {
  const code = currency.toUpperCase();
  const digits = new Intl.NumberFormat("en-US", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  const amount = unitAmount / 10 ** digits;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : digits,
  }).format(amount);
}

/** Start of the month the database counts in. */
export function monthStart(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}
