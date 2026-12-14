import Stripe from "stripe";
import { unstable_cache } from "next/cache";
import { serviceClient } from "../db/supabase";

import { formatPrice, stripeCustomer, paying, type PaidPlan, type Price, type Prices } from "./plans";

/**
 * Server-only Stripe wiring. The service-role key is used for one table,
 * public.subscriptions, which players can read but never write. Never import
 * this from a client component.
 */

export function billingConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
      process.env.STRIPE_PRICE_ID &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
}

/** Each paid plan's Stripe price id: STRIPE_PRICE_ID is Premium, STRIPE_PRO_PRICE_ID is Pro. */
export function priceId(plan: PaidPlan): string | undefined {
  return (plan === "pro" ? process.env.STRIPE_PRO_PRICE_ID : process.env.STRIPE_PRICE_ID) || undefined;
}

/** The plan a Stripe price belongs to. Anything that is not the Pro price is Premium, as before Pro existed. */
export function planOfPrice(id: string | null | undefined): PaidPlan {
  return id && id === process.env.STRIPE_PRO_PRICE_ID ? "pro" : "premium";
}

let client: Stripe | undefined;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Billing is not set up.");
  return (client ??= new Stripe(key));
}

/** Only called once billingConfigured() has checked the key is set. */
const admin = () => serviceClient()!;

/** Read from Stripe so the price shown is always the one checkout charges. Throws so a failure is not cached. */
const cachedPrice = unstable_cache(
  async (id: string): Promise<Price | null> => {
    const price = await stripe().prices.retrieve(id);
    if (price.unit_amount === null) return null;
    return { amount: formatPrice(price.unit_amount, price.currency), interval: price.recurring?.interval ?? "month" };
  },
  ["premium-price"],
  { revalidate: 3600 },
);

/** One plan's price, cached for an hour; null when that plan is not set up or Stripe cannot be reached. */
async function planPrice(plan: PaidPlan): Promise<Price | null> {
  const id = priceId(plan);
  if (!billingConfigured() || !id) return null;
  return cachedPrice(id).catch((error) => {
    console.error("planPrice", plan, error);
    return null;
  });
}

/** Premium's and Pro's prices, as checkout charges them. */
export async function planPrices(): Promise<Prices> {
  const [premium, pro] = await Promise.all([planPrice("premium"), planPrice("pro")]);
  return { premium, pro };
}

/** The fields the app keeps from a customer's subscriptions (newest first, as Stripe lists them). */
export function subscriptionRow(subscriptions: Stripe.Subscription[]) {
  // A cancelled old subscription must not hide a live one.
  const sub = subscriptions.find((s) => paying(s.status)) ?? subscriptions[0];
  const item = sub?.items.data[0];
  const end = sub?.cancel_at ?? item?.current_period_end ?? null;
  return {
    stripe_subscription_id: sub?.id ?? null,
    status: sub?.status ?? null,
    plan: planOfPrice(item?.price?.id),
    current_period_end: end === null ? null : new Date(end * 1000).toISOString(),
    cancel_at_period_end: Boolean(sub && (sub.cancel_at_period_end || sub.cancel_at)),
    updated_at: new Date().toISOString(),
  };
}

/**
 * Copy a customer's current subscription from Stripe. Webhooks can arrive
 * late or out of order, so this always reads Stripe rather than the event.
 */
export async function syncCustomer(customerId: string): Promise<void> {
  const db = admin();
  const { data: row, error } = await db.from("subscriptions").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  if (error) throw new Error(`syncCustomer: ${error.message}`);
  if (!row) return; // Not created by this app, or the account was deleted.
  const { data } = await stripe().subscriptions.list({ customer: customerId, status: "all", limit: 10 });
  const { error: writeError } = await db.from("subscriptions").update(subscriptionRow(data)).eq("stripe_customer_id", customerId);
  if (writeError) throw new Error(`syncCustomer: ${writeError.message}`);
}

/** Checkout returns before its webhook may land; sync now so the plan shows at once. */
export async function syncCheckout(sessionId: string, userId: string): Promise<void> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id === userId && typeof session.customer === "string") {
    await syncCustomer(session.customer);
  }
}

/** Re-read the player's own subscription, e.g. on return from switching plans in the billing portal. */
export async function syncUser(userId: string): Promise<void> {
  const { data, error } = await admin().from("subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`syncUser: ${error.message}`);
  if (data && stripeCustomer(data.stripe_customer_id)) await syncCustomer(data.stripe_customer_id);
}

/**
 * A billing-portal page that confirms moving the player's live subscription to
 * another plan's price, with Stripe's own proration preview. Null when there
 * is no single-item subscription to move.
 */
export async function switchPlanUrl(customerId: string, plan: PaidPlan, returnUrl: string, doneUrl: string): Promise<string | null> {
  const price = priceId(plan);
  if (!price) return null;
  const { data } = await stripe().subscriptions.list({ customer: customerId, status: "all", limit: 10 });
  const sub = data.find((s) => paying(s.status));
  const item = sub?.items.data.length === 1 ? sub.items.data[0] : undefined;
  if (!sub || !item || item.price.id === price) return null;
  const session = await stripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
    flow_data: {
      type: "subscription_update_confirm",
      subscription_update_confirm: { subscription: sub.id, items: [{ id: item.id, price, quantity: 1 }] },
      after_completion: { type: "redirect", redirect: { return_url: doneUrl } },
    },
  });
  return session.url;
}

/** The player's Stripe customer, created on their first checkout. */
export async function customerFor(user: { id: string; email: string }): Promise<{ id: string; status: string | null }> {
  const db = admin();
  const { data, error } = await db.from("subscriptions").select("stripe_customer_id,status").eq("user_id", user.id).maybeSingle();
  if (error) throw new Error(`customerFor: ${error.message}`);
  // A paid comp or App Store row is returned as it is; the caller sends that player elsewhere.
  if (data && (stripeCustomer(data.stripe_customer_id) || paying(data.status))) {
    return { id: data.stripe_customer_id, status: data.status };
  }
  // Stripe replays the same customer for this key for 24 h, so a double click cannot make two.
  const customer = await stripe().customers.create(
    { email: user.email || undefined, metadata: { user_id: user.id } },
    { idempotencyKey: `customer-${user.id}` },
  );
  // A lapsed App Store or comp row gives way to the new Stripe customer.
  const { error: insertError } = await db
    .from("subscriptions")
    .upsert(
      data
        ? { user_id: user.id, stripe_customer_id: customer.id, stripe_subscription_id: null, status: null, current_period_end: null, cancel_at_period_end: false }
        : { user_id: user.id, stripe_customer_id: customer.id },
      { onConflict: "user_id", ignoreDuplicates: !data },
    );
  if (insertError) throw new Error(`customerFor: ${insertError.message}`);
  return { id: customer.id, status: null };
}

/** Stop billing before an account is deleted. Deleting the customer cancels its subscriptions at once. */
export async function deleteCustomer(userId: string): Promise<void> {
  if (!billingConfigured()) return;
  const { data, error } = await admin().from("subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`deleteCustomer: ${error.message}`);
  if (!data || !stripeCustomer(data.stripe_customer_id)) return;
  try {
    await stripe().customers.del(data.stripe_customer_id);
  } catch (cause) {
    // Already removed in the Stripe dashboard: nothing left to bill.
    if ((cause as { code?: string }).code !== "resource_missing") throw cause;
  }
}
