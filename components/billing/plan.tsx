"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles, X } from "lucide-react";

import { manageBillingAction, upgradeAction } from "@/app/billing-actions";
import { AppStoreBuy, AppStoreTerms, ManageAppStoreLink } from "@/components/billing/app-store";
import { Badge, Button, type ButtonProps, Card, CardContent, CardHeader, CardTitle, Progress } from "@/components/ui/primitives";
import { ASK_PER_DAY, FEATURES, LIMITS, NEXT_PLAN, PLAN_NAMES, PLANS, priceText, type Billing, type Metered, type PaidPlan, type Prices } from "@/lib/billing/plans";
import { cn, formatDate } from "@/lib/utils";

type Size = "sm" | "lg";

function Submit({ children, variant, size = "sm" }: { children: React.ReactNode; variant?: ButtonProps["variant"]; size?: Size }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size={size} variant={variant} disabled={pending}>
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {children}
    </Button>
  );
}

/**
 * On the website, opens Stripe Checkout for the plan; a player who already
 * pays confirms the switch in Stripe's billing portal. In the iPhone app, buys
 * it with Apple In-App Purchase instead.
 */
export function UpgradeButton({ size, plan = "premium", variant }: { size?: Size; plan?: PaidPlan; variant?: ButtonProps["variant"] }) {
  return (
    <>
      <form action={upgradeAction} className="web-only stripe-only">
        <input type="hidden" name="plan" value={plan} />
        <Submit size={size} variant={variant}><Sparkles className="h-3.5 w-3.5" /> Upgrade to {PLAN_NAMES[plan]}</Submit>
      </form>
      <AppStoreBuy plan={plan} size={size} variant={variant} />
    </>
  );
}

/** Stripe's customer portal (card, invoices, cancelling), or Apple's subscriptions page for a plan bought in the iPhone app. */
export function ManageBillingButton({ size, variant = "secondary", appStore }: { size?: Size; variant?: ButtonProps["variant"]; appStore?: boolean }) {
  if (appStore) return <ManageAppStoreLink size={size} variant={variant} />;
  return (
    <>
      <form action={manageBillingAction} className="web-only stripe-only">
        <Submit variant={variant} size={size}>Manage billing</Submit>
      </form>
      <p className="ios-only text-[12px] leading-[1.6] text-fg-muted">
        Your plan is billed through the GolfDoc website. Sign in there to change or cancel it.
      </p>
    </>
  );
}

/** The three plans side by side, row by row from FEATURES. */
export function PlanTable({ className }: { className?: string }) {
  return (
    <table className={cn("w-full text-left text-[13px] sm:text-[14px]", className)}>
      <thead>
        <tr className="dsp text-[11px] tracking-[0.1em]">
          <th scope="col" className="pb-2.5 font-normal"><span className="sr-only">Feature</span></th>
          {PLANS.map((plan) => (
            <th key={plan} scope="col" className={cn("w-[22%] pb-2.5 pr-2 font-normal", plan === "free" ? "text-fg-muted" : "text-accent")}>
              {PLAN_NAMES[plan]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {FEATURES.map((feature) => (
          <tr key={feature.label} className="border-t border-border">
            <th scope="row" className="py-3 pr-3 font-semibold leading-snug">{feature.label}</th>
            {PLANS.map((plan) => (
              <td key={plan} className={cn("py-3 pr-2 leading-snug", plan === "free" ? "text-fg-muted" : "font-semibold")}>
                {feature[plan] ?? (
                  <>
                    <span aria-hidden className="font-normal text-fg-subtle">—</span>
                    <span className="sr-only">Not included</span>
                  </>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What the player reached, in their words: the popup's heading and why, and the plan that has it (Premium if unsaid). */
export type UpgradeReason = { title: string; message: string; plan?: PaidPlan };

/** The store apps that may not sell (Android, and iPhone before in-app purchase is set up), flagged in app/layout.tsx: nothing there opens a sales popup. */
export const storeApp = () => document.documentElement.hasAttribute("data-store-app");

/**
 * A plan message with its pitch ("Upgrade to Pro for …", "Premium has …")
 * wrapped in `.web-only`, so the store apps show only what happened. The
 * pitch is the database's own wording too (0015's usage trigger), which is
 * why it is split here rather than rewritten.
 */
export function PlanMessage({ text }: { text: string }) {
  const at = text.search(/ (Upgrade to (Premium|Pro)|(Premium|Pro) has)\b/);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className="web-only">{text.slice(at)}</span>
    </>
  );
}

const UpgradeContext = createContext<(reason: UpgradeReason) => void>(() => {
  if (!storeApp()) window.location.assign("/pricing");
});

/** Opens the upgrade popup. Outside an UpgradeProvider it goes to the pricing page instead. */
export const useUpgrade = () => useContext(UpgradeContext);

/**
 * The upgrade popup, once for the whole app: a screen opens it with
 * useUpgrade() when a Free player reaches something that needs Premium. A
 * native <dialog> for the focus trap and Escape, rising from the bottom.
 */
export function UpgradeProvider({ prices, children }: { prices: Prices; children: React.ReactNode }) {
  const [reason, setReason] = useState<UpgradeReason | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = useCallback((next: UpgradeReason) => {
    if (!storeApp()) setReason(next);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (reason && !element.open) element.showModal();
    else if (!reason && element.open) element.close();
  }, [reason]);
  const plan = reason?.plan ?? "premium";

  return (
    <UpgradeContext.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="upgrade-title"
        onClose={() => setReason(null)}
        /* Clicking the backdrop lands on the dialog itself, never a child. */
        onClick={(event) => {
          if (event.target === dialog.current) setReason(null);
        }}
        className="m-0 mt-auto max-h-[92svh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-bg p-0 text-fg backdrop:bg-[rgb(20_24_15_/_0.55)] sm:m-auto sm:max-w-[440px] sm:rounded-[28px]"
      >
        <div className="flex flex-col gap-4 px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5">
          <div className="flex items-center justify-between">
            <span className="dsp inline-flex h-9 items-center gap-2 rounded-full bg-ink pl-1 pr-3.5 text-[11px] text-white">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#3a3f33] text-gold">
                <Sparkles className="h-3.5 w-3.5" fill="currentColor" />
              </span>
              {PLAN_NAMES[plan]}
            </span>
            <button
              type="button"
              onClick={() => setReason(null)}
              aria-label="Close"
              className="press flex h-11 w-11 items-center justify-center rounded-full bg-surface"
            >
              <X className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <h2 id="upgrade-title" className="dsp text-[34px] leading-[0.98]">{reason?.title}</h2>
            <p className="text-[14px] leading-relaxed text-fg-muted">{reason?.message}</p>
          </div>
          <div className="web-only rounded-[22px] bg-surface px-4 pb-1 pt-4">
            <PlanTable />
          </div>
          <div className="web-only flex flex-col gap-2.5">
            <UpgradeButton size="lg" plan={plan} />
            <p className="stripe-only text-center text-[13px] text-fg-muted">{priceText(prices[plan])} · cancel any time</p>
            <AppStoreTerms />
          </div>
          <Link
            href="/pricing"
            onClick={() => setReason(null)}
            className="web-only self-center text-[13px] font-semibold text-accent underline underline-offset-2"
          >
            Compare plans
          </Link>
        </div>
      </dialog>
    </UpgradeContext.Provider>
  );
}

/** Opens the popup as the screen appears, for a screen that is itself what the plan has run out of. */
export function OpenUpgrade({ title, message }: UpgradeReason) {
  const upgrade = useUpgrade();
  useEffect(() => upgrade({ title, message }), [upgrade, title, message]);
  return null;
}

/** Stands in for a section the player's plan doesn't have; its button opens the upgrade popup. */
export function UpgradePrompt({ title, message, plan = "premium" }: UpgradeReason) {
  const upgrade = useUpgrade();
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1 basis-60">
          <p className="flex items-center gap-2 text-[15px] font-semibold">
            {title} <Badge tone="accent" className="web-only">{PLAN_NAMES[plan]}</Badge>
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-fg-muted"><PlanMessage text={message} /></p>
        </div>
        <Button type="button" size="sm" onClick={() => upgrade({ title, message, plan })} className="web-only">
          <Sparkles className="h-3.5 w-3.5" /> Unlock with {PLAN_NAMES[plan]}
        </Button>
      </CardContent>
    </Card>
  );
}

const METERS: { kind: Metered; label: string }[] = [
  { kind: "swing", label: "Swing analyses" },
  { kind: "round", label: "Rounds" },
  { kind: "drill", label: "Personal drills" },
];

/** What the next plan up adds, for the plan card. */
const PITCH: Record<PaidPlan, string> = {
  premium: `Premium gives you ${LIMITS.premium.swing} swing analyses and ${LIMITS.premium.round} rounds a month, the full strokes-gained breakdown and ${ASK_PER_DAY.premium} AI coach answers a day.`,
  pro: `Pro gives you ${LIMITS.pro.swing} swing analyses a month, unlimited rounds, ${ASK_PER_DAY.pro} AI coach answers a day, and drills the coach designs just for you from your own rounds, swings and practice.`,
};

export function PlanCard({ billing, notice }: { billing: Billing; notice: string | null }) {
  const paid = billing.plan !== "free";
  const name = PLAN_NAMES[billing.plan];
  const next = NEXT_PLAN[billing.plan];
  const end = billing.periodEnd ? formatDate(billing.periodEnd) : null;
  return (
    <Card id="plan" className="scroll-mt-6">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>Plan</CardTitle>
        <Badge tone={paid ? "accent" : "neutral"}>{name}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {notice ? <p role="status" className="rounded-lg bg-surface-2 p-3 text-sm">{notice}</p> : null}
        {!billing.appStore && (billing.status === "past_due" || billing.status === "unpaid") ? (
          <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">
            Your last payment did not go through. Update your card in billing to get your plan back.
          </p>
        ) : null}
        <div className="space-y-3">
          {METERS.filter(({ kind }) => LIMITS[billing.plan][kind] !== 0).map(({ kind, label }) => {
            const limit = LIMITS[billing.plan][kind];
            const used = billing.used[kind];
            return (
              <div key={kind} className="space-y-1.5">
                <div className="flex justify-between text-[13px]">
                  <span>{label}</span>
                  <span className="tabular text-fg-muted">
                    {limit === null ? `${used} this month · unlimited` : `${used} of ${limit} this month`}
                  </span>
                </div>
                <Progress
                  value={limit === null ? 0 : used / limit}
                  tone={limit !== null && used >= limit ? "bad" : "accent"}
                  label={`${label} used this month`}
                />
              </div>
            );
          })}
          <p className="text-[11px] text-fg-subtle">Allowances reset on the 1st of each month (UTC).</p>
        </div>
        {paid ? (
          <>
            {end ? <p className="text-[13px] text-fg-muted">{billing.cancelAtPeriodEnd ? `${name} ends ${end}.` : `Renews ${end}.`}</p> : null}
            {billing.comp ? <p className="text-[13px] text-fg-muted">{name} is on us for testing; there is nothing to pay.</p> : null}
          </>
        ) : null}
        {next && !billing.comp ? (
          <p className="web-only text-[13px] leading-relaxed text-fg-muted">
            {PITCH[next]}{" "}
            <Link href="/pricing" className="font-semibold text-accent underline underline-offset-2">Compare plans</Link>
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {next && !billing.comp ? <UpgradeButton plan={next} /> : null}
          {billing.plan === "free" ? <UpgradeButton plan="pro" variant="secondary" /> : null}
          {billing.status && !billing.comp ? <ManageBillingButton appStore={billing.appStore} /> : null}
        </div>
        {next && !billing.comp ? <AppStoreTerms /> : null}
      </CardContent>
    </Card>
  );
}
