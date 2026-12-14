import { timingSafeEqual } from "node:crypto";

import { serviceClient } from "../db/supabase";
import { APPSTORE_PREFIX, paying, type PaidPlan } from "./plans";

/**
 * Server-only App Store billing, through RevenueCat. The iPhone app buys with
 * Apple In-App Purchase; RevenueCat checks Apple's receipts and keeps each
 * player's entitlements under their Supabase user id. This file copies that
 * into public.subscriptions, where the database's limits read it, exactly as
 * lib/billing/stripe.ts does for website purchases.
 *
 * RevenueCat entitlements must be named "premium" and "pro".
 */

export function appStoreConfigured(): boolean {
  return Boolean(process.env.REVENUECAT_SECRET_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);
}

type Entitlement = { expires_date: string | null; grace_period_expires_date?: string | null; product_identifier: string };
type Subscription = { unsubscribe_detected_at?: string | null };
/** The parts of RevenueCat's GET /v1/subscribers/{id} answer this app reads. */
export type Subscriber = { entitlements?: Record<string, Entitlement>; subscriptions?: Record<string, Subscription> };

/** When an entitlement stops; Apple's billing grace period counts as paid. Null: never (a lifetime grant). */
function endsAt(e: Entitlement): number | null {
  if (!e.expires_date) return null;
  return Math.max(Date.parse(e.expires_date), e.grace_period_expires_date ? Date.parse(e.grace_period_expires_date) : 0);
}

/**
 * The subscriptions row fields for a player as RevenueCat sees them; null when
 * they have never had either entitlement. Pro wins over Premium.
 */
export function appStoreRow(subscriber: Subscriber, now = Date.now()) {
  const entitlements = subscriber.entitlements ?? {};
  const live = (plan: PaidPlan) => {
    const e = entitlements[plan];
    if (!e) return false;
    const end = endsAt(e);
    return end === null || end > now;
  };
  const had = (["pro", "premium"] as const).filter((p) => entitlements[p]);
  if (!had.length) return null;
  // The live plan, or else whichever lapsed last, so the plan card can say when it ended.
  const plan = had.find(live) ?? had.reduce((a, b) => ((endsAt(entitlements[a]!) ?? 0) >= (endsAt(entitlements[b]!) ?? 0) ? a : b));
  const e = entitlements[plan]!;
  return {
    stripe_subscription_id: null,
    status: live(plan) ? "active" : "expired",
    plan,
    current_period_end: e.expires_date,
    cancel_at_period_end: Boolean(subscriber.subscriptions?.[e.product_identifier]?.unsubscribe_detected_at),
    updated_at: new Date(now).toISOString(),
  };
}

/** Supabase user ids are UUIDs; RevenueCat's own anonymous ids ($RCAnonymousID:…) are not players here. */
export const isUserId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/** The webhook's Authorization header against REVENUECAT_WEBHOOK_AUTH, in constant time. */
export function webhookAuthorized(header: string | null): boolean {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Copy one player's App Store plan from RevenueCat. Like the Stripe sync, it
 * always reads RevenueCat rather than trusting a webhook's body, so late or
 * repeated events are harmless. A paying website or comp plan is never
 * replaced, and a lapsed App Store plan never replaces a website customer.
 */
export async function syncAppStoreUser(userId: string): Promise<void> {
  if (!isUserId(userId)) return;
  const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${process.env.REVENUECAT_SECRET_KEY}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`syncAppStoreUser: RevenueCat answered ${response.status}`);
  const { subscriber } = (await response.json()) as { subscriber: Subscriber };
  const row = appStoreRow(subscriber);
  if (!row) return;

  const db = serviceClient()!;
  const { data: current, error } = await db.from("subscriptions").select("stripe_customer_id,status").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`syncAppStoreUser: ${error.message}`);
  if (current && !current.stripe_customer_id.startsWith(APPSTORE_PREFIX) && (paying(current.status) || row.status !== "active")) return;
  const { error: writeError } = await db
    .from("subscriptions")
    .upsert({ user_id: userId, stripe_customer_id: `${APPSTORE_PREFIX}${userId}`, ...row }, { onConflict: "user_id" });
  // The account was deleted after it bought: nothing to keep.
  if (writeError && writeError.code !== "23503") throw new Error(`syncAppStoreUser: ${writeError.message}`);
}
