"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import type { PurchasesPackage, PurchasesPlugin } from "@revenuecat/purchases-capacitor";

import { mayBuyInAppAction, syncAppStoreAction } from "@/app/billing-actions";
import { Button, ButtonLink, type ButtonProps } from "@/components/ui/primitives";
import { APP_STORE_MANAGE_URL, APP_STORE_PRODUCTS, PLAN_NAMES, type PaidPlan } from "@/lib/billing/plans";
import { browserClient } from "@/lib/db/supabase";

/**
 * Apple In-App Purchase, inside the iPhone app only. app/layout.tsx sets
 * data-ios-app before first paint when the app has the purchases plugin and
 * NEXT_PUBLIC_REVENUECAT_IOS_KEY is set; everywhere else these render nothing,
 * and `.ios-only` / `.stripe-only` in globals.css swap the static text.
 */
const iosApp = () => document.documentElement.hasAttribute("data-ios-app");

function useIosApp(): boolean {
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(iosApp()), []);
  return ios;
}

type Store = { purchases: PurchasesPlugin; packages: Partial<Record<PaidPlan, PurchasesPackage>> };
let store: { userId: string; ready: Promise<Store> } | null = null;
/** Why a plan can't be bought, shown under its button so a failed store setup can be told from a missing product. */
let problem: string | null = null;

/** RevenueCat, set up for the signed-in player once per app session, with each plan's App Store package. */
async function appStore(): Promise<Store> {
  const { data } = (await browserClient()?.auth.getSession()) ?? { data: { session: null } };
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Sign in first.");
  if (store?.userId !== userId) {
    const ready = (async () => {
      const { Purchases } = await import("@revenuecat/purchases-capacitor");
      // Purchases are kept under the Supabase user id, which the server reads back from RevenueCat.
      if ((await Purchases.isConfigured()).isConfigured) await Purchases.logIn({ appUserID: userId });
      else await Purchases.configure({ apiKey: process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY!, appUserID: userId });
      const offerings = await Purchases.getOfferings();
      const all = offerings.current?.availablePackages ?? [];
      problem = offerings.current ? `The store offers: ${all.map((p) => p.product.identifier).join(", ") || "nothing"}.` : "The store has no current offering.";
      const find = (plan: PaidPlan) => all.find((p) => p.product.identifier === APP_STORE_PRODUCTS[plan]);
      return { purchases: Purchases, packages: { premium: find("premium"), pro: find("pro") } };
    })();
    store = { userId, ready };
    ready.catch(() => {
      if (store?.ready === ready) store = null; // try again next time
    });
  }
  return store.ready;
}

/** The plan's App Store package once it has loaded; undefined while loading, null if it can't be bought. */
function usePackage(plan: PaidPlan, ios: boolean): PurchasesPackage | null | undefined {
  const [pkg, setPkg] = useState<PurchasesPackage | null | undefined>(undefined);
  useEffect(() => {
    if (!ios) return;
    let live = true;
    appStore()
      .then((s) => live && setPkg(s.packages[plan] ?? null))
      .catch((error) => {
        console.error("app store", error);
        problem = error instanceof Error ? error.message : String(error);
        if (live) setPkg(null);
      });
    return () => {
      live = false;
    };
  }, [ios, plan]);
  return pkg;
}

/** The App Store price, "$9.99", in the player's own currency. */
export function AppStorePrice({ plan, className }: { plan: PaidPlan; className?: string }) {
  const ios = useIosApp();
  const pkg = usePackage(plan, ios);
  if (!ios) return null;
  if (pkg === undefined) return <Loader2 aria-label="Loading price" className="h-6 w-6 animate-spin self-center" />;
  return pkg ? <span className={className}>{pkg.product.priceString}</span> : null;
}

/** Buys the plan with Apple In-App Purchase; Apple moves a Premium subscriber to Pro itself. */
export function AppStoreBuy({ plan, size = "sm", variant }: { plan: PaidPlan; size?: "sm" | "lg"; variant?: ButtonProps["variant"] }) {
  const ios = useIosApp();
  const pkg = usePackage(plan, ios);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!ios) return null;

  async function buy() {
    if (!pkg) return;
    setBusy(true);
    setMessage(null);
    try {
      // A plan paid on the website is changed there, so nobody pays twice.
      if (!(await mayBuyInAppAction())) {
        setMessage("Your plan is billed through the GolfDoc website. Change it there.");
        return;
      }
      const { purchases } = await appStore();
      await purchases.purchasePackage({ aPackage: pkg });
      await syncAppStoreAction();
      router.refresh();
    } catch (error) {
      if (!(error as { userCancelled?: boolean | null }).userCancelled) {
        console.error("app store purchase", error);
        setMessage("The purchase didn't go through. You haven't been charged. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Button type="button" size={size} variant={variant} disabled={busy || !pkg} onClick={buy}>
        {busy || pkg === undefined ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
        {pkg === null ? `${PLAN_NAMES[plan]} isn't available right now` : `Upgrade to ${PLAN_NAMES[plan]}`}
        {pkg ? ` · ${pkg.product.priceString} a month` : null}
      </Button>
      {message ? <p role="alert" className="text-[12px] text-bad">{message}</p> : null}
      {pkg === null && problem ? <p className="text-[11px] text-fg-muted">{problem}</p> : null}
    </div>
  );
}

/**
 * What App Review requires next to a subscription offer (guideline 3.1.2):
 * how it renews, how to cancel, the terms and privacy policy, and a way to
 * restore earlier purchases.
 */
export function AppStoreTerms({ dark }: { dark?: boolean }) {
  const ios = useIosApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!ios) return null;

  async function restore() {
    setBusy(true);
    setMessage(null);
    try {
      const { purchases } = await appStore();
      const { customerInfo } = await purchases.restorePurchases();
      await syncAppStoreAction();
      router.refresh();
      setMessage(Object.keys(customerInfo.entitlements.active).length ? "Your purchases are restored." : "There are no purchases to restore on this Apple ID.");
    } catch (error) {
      console.error("app store restore", error);
      setMessage("Couldn't restore purchases. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const tone = dark ? "text-white/60" : "text-fg-muted";
  const link = dark ? "font-semibold text-white underline underline-offset-2" : "font-semibold text-accent underline underline-offset-2";
  return (
    <div className={`flex flex-col gap-2 text-center text-[11px] leading-relaxed ${tone}`}>
      <p>
        Premium and Pro are monthly subscriptions, charged to your Apple ID. They renew automatically at the price shown
        unless you cancel at least 24 hours before the end of the month. Manage or cancel them in Settings → your name →
        Subscriptions.
      </p>
      <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <Link href="/terms" className={link}>Terms of use</Link>
        <Link href="/privacy" className={link}>Privacy policy</Link>
        <button type="button" onClick={restore} disabled={busy} className={`${link} inline-flex items-center gap-1`}>
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          Restore purchases
        </button>
      </p>
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

/** Apple's own page for changing or cancelling the plan; it opens outside the app. */
export function ManageAppStoreLink({ size = "sm", variant = "secondary" }: { size?: "sm" | "lg"; variant?: ButtonProps["variant"] }) {
  return (
    <ButtonLink href={APP_STORE_MANAGE_URL} target="_blank" rel="noreferrer" size={size} variant={variant}>
      Manage in the App Store
    </ButtonLink>
  );
}
