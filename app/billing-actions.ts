"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import * as repo from "@/lib/db/repo";
import { paying, stripeCustomer, type PaidPlan } from "@/lib/billing/plans";
import { appStoreConfigured, syncAppStoreUser } from "@/lib/billing/appstore";
import { billingConfigured, customerFor, priceId, stripe, switchPlanUrl } from "@/lib/billing/stripe";

/** Where Stripe sends the player back to: the address they are using now. */
async function origin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? `https://${h.get("host")}`;
}

/**
 * Stripe-hosted pages for the signed-in player: checkout to subscribe to a
 * plan, or the customer portal to change card, see invoices or cancel. A
 * player who already pays never checks out twice: asking for another plan
 * opens Stripe's confirm page for moving their subscription to it, and
 * anything else opens the portal.
 */
async function billingPage(want: "upgrade" | "manage", plan: PaidPlan = "premium"): Promise<never> {
  const user = await repo.currentUser();
  if (!user) redirect("/login");
  if (repo.mode() !== "supabase" || !billingConfigured() || !priceId(plan)) redirect("/profile?billing=unavailable#plan");

  let url: string | null;
  try {
    const customer = await customerFor(user);
    const base = await origin();
    const portal = async () =>
      (await stripe().billingPortal.sessions.create({ customer: customer.id, return_url: `${base}/profile#plan` })).url;
    // Paid through the App Store or given free: there is nothing to buy or manage in Stripe.
    if (!stripeCustomer(customer.id)) url = "/profile?billing=elsewhere#plan";
    else if (want === "manage") url = await portal();
    else if (paying(customer.status)) {
      // Moving between plans; when Stripe can't show that page, the portal still can.
      url = await switchPlanUrl(customer.id, plan, `${base}/profile#plan`, `${base}/profile?billing=switched#plan`)
        .catch((error) => {
          console.error("switchPlan", error);
          return null;
        }) ?? (await portal());
    } else {
      url = (
        await stripe().checkout.sessions.create({
          mode: "subscription",
          customer: customer.id,
          client_reference_id: user.id,
          line_items: [{ price: priceId(plan)!, quantity: 1 }],
          allow_promotion_codes: true,
          success_url: `${base}/profile?checkout={CHECKOUT_SESSION_ID}#plan`,
          cancel_url: `${base}/profile#plan`,
        })
      ).url;
    }
  } catch (error) {
    console.error("billing", error);
    url = null;
  }
  redirect(url ?? "/profile?billing=error#plan");
}

/** The form says which plan: a hidden `plan` field, "premium" or "pro". */
export async function upgradeAction(formData: FormData): Promise<void> {
  await billingPage("upgrade", formData.get("plan") === "pro" ? "pro" : "premium");
}

export async function manageBillingAction(): Promise<void> {
  await billingPage("manage");
}

/**
 * The iPhone app calls this right after an App Store purchase or restore, so
 * the plan shows at once rather than when RevenueCat's webhook lands. It only
 * ever re-reads the signed-in player's own purchases from RevenueCat.
 */
export async function syncAppStoreAction(): Promise<boolean> {
  const user = await repo.currentUser();
  if (!user || repo.mode() !== "supabase" || !appStoreConfigured()) return false;
  try {
    await syncAppStoreUser(user.id);
    return true;
  } catch (error) {
    console.error("app store sync", error);
    return false;
  }
}

/** Before an App Store purchase: false when the player's plan is paid on the website or given free, so nobody pays twice. */
export async function mayBuyInAppAction(): Promise<boolean> {
  const user = await repo.currentUser();
  if (!user || repo.mode() !== "supabase") return false;
  const billing = await repo.getBilling(user.id);
  return billing.plan === "free" || Boolean(billing.appStore);
}
