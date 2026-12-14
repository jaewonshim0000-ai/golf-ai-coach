/**
 * Tester accounts with Pro, for a closed test before launch.
 *
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service_role key from Supabase → Project Settings → API>"
 *   npm run testers -- you@gmail.com 10
 *
 * Makes you+tester01@gmail.com … you+tester10@gmail.com: plus-addresses of
 * your own inbox, so any confirmation or password-reset email reaches you, not
 * a stranger. Each is confirmed (no email step) with a random password and
 * Pro: a subscriptions row whose customer id starts with comp_, which
 * Stripe never sees and the webhook never rewrites. Running it again keeps
 * existing passwords and just grants Pro again (needs migration 0015).
 *
 * The passwords are written to test-accounts.csv (git-ignored), never printed.
 * Hand each tester one line of it. Add --dry-run to see the emails only.
 *
 * To take Pro back before launch, in the Supabase SQL editor:
 *   update public.subscriptions set status = 'canceled' where stripe_customer_id like 'comp_%';
 */
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

import { COMP_PREFIX } from "../lib/billing/plans";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const [base, countArg = "10"] = args.filter((arg) => !arg.startsWith("--"));
const count = Number(countArg);
const match = base?.match(/^([^@+\s]+)@([^@\s]+\.[^@\s]+)$/);
if (!match || !Number.isInteger(count) || count < 1 || count > 50) {
  console.error("Usage: npm run testers -- you@example.com [count 1–50] [--dry-run]");
  process.exit(1);
}
const emails = Array.from({ length: count }, (_, i) => `${match[1]}+tester${String(i + 1).padStart(2, "0")}@${match[2]}`);

if (dryRun) {
  console.log(emails.join("\n"));
  process.exit(0);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the service_role key, not the anon key).");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Every existing account by email, for re-runs. */
async function existingUsers(): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) if (user.email) found.set(user.email.toLowerCase(), user.id);
    if (data.users.length < 1000) return found;
  }
}

const existing = await existingUsers();
const rows = ["email,password,note"];
let failed = 0;
for (const [index, email] of emails.entries()) {
  let id = existing.get(email.toLowerCase());
  let password = "(unchanged: account already existed)";
  if (!id) {
    // 16 random characters plus one of each kind, for projects that require them.
    password = `${randomBytes(12).toString("base64url")}a7Z!`;
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: `Tester ${index + 1}` },
    });
    if (error || !data.user) {
      console.error(`${email}: ${error?.message ?? "not created"}`);
      failed++;
      continue;
    }
    id = data.user.id;
  }
  const { error } = await db.from("subscriptions").upsert(
    {
      user_id: id,
      stripe_customer_id: `${COMP_PREFIX}${id}`,
      stripe_subscription_id: null,
      status: "active",
      plan: "pro",
      current_period_end: null,
      cancel_at_period_end: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    console.error(`${email}: account ready but Pro not granted: ${error.message}`);
    failed++;
    continue;
  }
  rows.push(`${email},${password},Pro`);
  console.log(`${email}: ready with Pro`);
}

writeFileSync("test-accounts.csv", `${rows.join("\n")}\n`, { mode: 0o600 });
console.log(`\n${rows.length - 1} of ${emails.length} ready. Sign-in details are in test-accounts.csv.`);
if (failed) process.exit(1);
