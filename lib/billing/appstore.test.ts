import { test } from "node:test";
import assert from "node:assert/strict";

import { appStoreRow, isUserId, webhookAuthorized } from "./appstore";
import { planFor, stripeCustomer } from "./plans";

const NOW = Date.parse("2027-01-15T00:00:00Z");
const ent = (expires: string | null, product: string, grace?: string) => ({
  expires_date: expires, grace_period_expires_date: grace ?? null, product_identifier: product,
});

test("app store: RevenueCat entitlements map to the plan the app enforces", () => {
  assert.equal(appStoreRow({ entitlements: {} }, NOW), null);

  const premium = appStoreRow({ entitlements: { premium: ent("2027-02-01T00:00:00Z", "p") }, subscriptions: { p: {} } }, NOW)!;
  assert.equal(planFor(premium.status, premium.plan), "premium");
  assert.equal(premium.current_period_end, "2027-02-01T00:00:00Z");
  assert.equal(premium.cancel_at_period_end, false);

  // Pro wins over Premium; cancelling in Settings keeps it until the period ends.
  const both = appStoreRow({
    entitlements: { premium: ent("2027-02-01T00:00:00Z", "p"), pro: ent("2027-02-03T00:00:00Z", "x") },
    subscriptions: { x: { unsubscribe_detected_at: "2027-01-10T00:00:00Z" } },
  }, NOW)!;
  assert.equal(planFor(both.status, both.plan), "pro");
  assert.equal(both.cancel_at_period_end, true);

  // Lapsed is Free, and remembers the plan that lapsed last; Apple's grace period still counts as paid.
  const lapsed = appStoreRow({ entitlements: { premium: ent("2026-12-01T00:00:00Z", "p"), pro: ent("2027-01-01T00:00:00Z", "x") } }, NOW)!;
  assert.deepEqual([lapsed.status, lapsed.plan, planFor(lapsed.status, lapsed.plan)], ["expired", "pro", "free"]);
  const grace = appStoreRow({ entitlements: { premium: ent("2027-01-10T00:00:00Z", "p", "2027-01-20T00:00:00Z") } }, NOW)!;
  assert.equal(planFor(grace.status, grace.plan), "premium");

  // Only Supabase ids are players; comp and App Store rows are never sent to Stripe.
  assert.equal(isUserId("6f1c2b8e-4a1d-4c3e-9b2a-1f2e3d4c5b6a"), true);
  assert.equal(isUserId("$RCAnonymousID:abc"), false);
  assert.equal(stripeCustomer("cus_123"), true);
  assert.equal(stripeCustomer("appstore_x"), false);
  assert.equal(stripeCustomer("comp_x"), false);

  process.env.REVENUECAT_WEBHOOK_AUTH = "Bearer s3cret";
  assert.equal(webhookAuthorized("Bearer s3cret"), true);
  assert.equal(webhookAuthorized("Bearer s3creT"), false);
  assert.equal(webhookAuthorized(null), false);
});
