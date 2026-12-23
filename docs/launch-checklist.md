# Launch checklist

Written 2026-12-02 against `main` at `0efaa71` (after PR #52). It lists what is still needed before strangers can sign up, pay, and install the phone apps. It replaces the "Decisions only you can make" list in `commercial-readiness.md`.

The phone apps load the website, so every website step below also fixes the apps. Do Part 1 first.

## Update on 2026-12-13: App Store in-app purchase

The iPhone app now sells Premium and Pro with Apple In-App Purchase (option C below), so 1.0.0 can earn money from the first day. RevenueCat checks Apple's receipts. The server copies each player's plan into `public.subscriptions`, so the database limits work the same as for Stripe. **No new SQL.** App Store rows use the customer id `appstore_<user id>`, like tester rows use `comp_`. Android still sells nothing (the TWA can't use the plugin). The website keeps Stripe until you decide to drop it.

Until `NEXT_PUBLIC_REVENUECAT_IOS_KEY` is set and the iPhone build has the plugin, the app behaves as before and sells nothing. So the code is safe to deploy first.

### Your steps, in order

**1. Apple: agreements and money** (App Store Connect)

1. **Business → Agreements:** accept the **Paid Apps** agreement, and add your bank account and tax form (W-9 in the US). Purchases, even sandbox test ones, don't work until it shows **Active**.
2. Apply to the **App Store Small Business Program** (developer.apple.com/app-store/small-business-program). Apple then takes 15% instead of 30%.

**2. Apple: the two subscriptions** (App Store Connect → your app → Monetization → Subscriptions)

1. Create a subscription group named **GolfDoc**.
2. Add two subscriptions to it. The product ids must be exactly these; they are in `lib/billing/plans.ts`:

| | Product ID | Duration | Level in group | Price |
|---|---|---|---|---|
| Pro | `com.golfaicoach.pro.monthly` | 1 month | 1 (top) | yours to choose |
| Premium | `com.golfaicoach.premium.monthly` | 1 month | 2 | $9.99, like the website |

   Pro must rank above Premium, so Apple treats Premium → Pro as an upgrade, charges the difference and starts Pro at once.
3. Give each one a display name, a description and a review screenshot (the Plans screen).

**3. Apple: a key for RevenueCat**

Go to **Users and Access → Integrations → In-App Purchase** and generate a key. Download the `.p8` file (Apple allows only one download). Note the Key ID and the Issuer ID.

**4. RevenueCat** (revenuecat.com; free until your revenue is meaningful)

1. Create a project **GolfDoc**, then add an **App Store** app with bundle id `com.golfaicoach.app`. Upload the In-App Purchase key from step 3.
2. **Products:** import the two subscriptions.
3. **Entitlements:** create `premium` (attach the Premium product) and `pro` (attach the Pro product). The names must be exactly these.
4. **Offerings:** in the **default** offering (it must be "current"), add two packages, one with each product. Package names don't matter; the app finds products by id.
5. **Apple Server Notifications:** RevenueCat shows a URL. Paste it into App Store Connect → App Information → **App Store Server Notifications** (Production and Sandbox, Version 2), so cancellations and refunds reach RevenueCat at once.
6. **API keys:**
   - Copy the App Store app's **public** key (`appl_…`).
   - Create a **secret** key, API version **V1** (`sk_…`).
7. **Integrations → Webhooks:** add a webhook.
   - URL: `https://<domain>/api/revenuecat/webhook`
   - Authorization header: a long random string. Make one in PowerShell with `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`.
   - Environment: both production and sandbox (TestFlight and App Review buy in sandbox).

**5. Vercel → Settings → Environment Variables (Production), then redeploy**

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_REVENUECAT_IOS_KEY` | the `appl_…` public key |
| `REVENUECAT_SECRET_KEY` | the `sk_…` secret key |
| `REVENUECAT_WEBHOOK_AUTH` | the same random string as the webhook's Authorization header |

**6. Supabase and merging**

This builds on the Pro plan (PR #73). In order:
1. Run `supabase/migrations/0015_pro_plan.sql` in the SQL editor.
2. Merge PR #73.
3. Merge this PR.

The Stripe Pro price (`STRIPE_PRO_PRICE_ID`) only matters if the website keeps selling.

**7. Test on your iPhone with TestFlight**

Run **Actions → TestFlight**, install the build, sign in with a Free account. TestFlight purchases are free sandbox purchases with your own Apple ID.
- Buy Premium. Profile → Plan should show Premium within a few seconds.
- Upgrade to Pro. Apple's sheet shows it as an upgrade.
- Delete the app, reinstall, sign in, tap **Restore purchases**.
- In RevenueCat → Customers, your account id should show the purchases. In Vercel's logs, `/api/revenuecat/webhook` should answer 200.
- Sandbox months last 5 minutes, so you can watch a renewal and an expiry happen.

**8. Submit 1.0.0** with both subscriptions added on the version page (see `mobile/ios/store/listing.md`). Add `Terms of use: https://<domain>/terms` to the end of the App Store description; guideline 3.1.2 asks for it.

## Update on 2026-12-10: GolfDoc

- The app is now called **GolfDoc** on the website, both phone apps, the store listings, the link preview image and the Play feature graphic. The package and bundle ID stay `com.golfaicoach.app`, and the web address stays the same.
- `lib/legal.ts` is filled in and the draft banner is off. The address must be updated when the owner moves (early 2027).
- Done in production: migrations 0013 and 0014, `ADMIN_EMAILS`, and the Stripe sandbox webhook secret (deliveries return 200). Stripe is still in sandbox mode.

## Update on 2026-12-09: App Store pass

An audit for the first App Store submission. Fixed in code:

- **AI consent (App Review 5.1.2(i)).** Since November 2025, Apple requires apps to say when personal data goes to a third-party AI and to ask first. Every signed-in player now sees a one-time sheet that says what goes to Anthropic. **Allow** or **Not now** is saved on the account, in Supabase auth user metadata, so no migration is needed. Until a player says yes, the server sends Anthropic nothing (`aiAllowed()` in `lib/ai/provider.ts`), and coaching is written by rules. Profile → AI coaching changes the answer. The privacy policy says the same. The model no longer receives the player's name either.
- **No selling left in the store apps.** The upgrade popup no longer opens there. The "Upgrade to Premium for …" and "Premium has …" sentences, and the Premium badge on locked cards, are hidden. On a Free account with no analyses left, Record now explains the limit instead of doing nothing.
- **Help page** at `/support`, for the App Store's Support URL. It is linked from Profile, the sign-in screens and the sitemap.
- **Renewal wording** under the website's Upgrade button, and in the terms: Premium renews monthly, and players cancel on the website.
- **Pricing page:** a "Coming soon: on-course GPS" note in the Premium card.

**Later the same day:** the swing camera fills the screen, can flip to the front camera, and can crop in before recording. It uses the camera's own zoom where the browser offers one; elsewhere it uses a centre crop. There is also a feedback inbox: players write from Profile → Send feedback, and you read and close messages at `/inbox`. Both inbox steps below are needed before that PR is merged.

Still yours, in order:

0. **Feedback inbox:** in the Supabase SQL editor, run `supabase/migrations/0014_feedback.sql`. In Vercel, set `ADMIN_EMAILS` to the email you sign in with, then redeploy. `SUPABASE_SERVICE_ROLE_KEY` is already set for Stripe; the inbox reads with it. The **App usage** page (`/usage`, linked under Inbox on Profile) uses the same two settings, plus `supabase/migrations/0018_owner_stats.sql`.
1. **Fill in `lib/legal.ts`** (step 5). The privacy, terms and Help pages show `[bracketed]` placeholders, and App Review rejects incomplete legal and support pages.
2. **Apply migration 0013** (step 1). It was still missing on 2026-12-05.
3. **Custom SMTP, then turn Confirm email back on** (step 4). With confirmation off, anyone can sign up with someone else's email address, and bots can create free accounts to use up the AI allowance.
4. **App Store Connect:** the app record, the listing from `mobile/ios/store/listing.md` (Support URL `/support`; age rating 16+ to match the terms), App Privacy answers, and a **Free** reviewer account.
5. **Stripe test purchase, then live mode** (step 6). Run the tester revoke SQL (step 10) before launch.
6. **Anthropic spend limit, Sentry DSN, paid hosting** (steps 2, 7, 8).

## Status on 2026-12-05

Everything Claude can do without your accounts is done. What's left needs you to sign in somewhere, pay, or decide.

| Step | State |
|---|---|
| 1. Migration 0013 | **Not applied** in production (checked 2026-12-05). Yours: 5 minutes in the Supabase SQL editor. |
| 2. Paid hosting | Yours: Vercel Pro and Supabase Pro. |
| 3. Domain | Yours to decide. Once you tell Claude, Claude updates the three app files. |
| 4. Sign-up email | Yours: email service, DNS records, Supabase SMTP. |
| 5. Privacy and terms | Supabase region filled in (North Virginia, found from the database address). The rest needs your details. |
| 6. Stripe | Yours: one test purchase, then live mode. |
| 7. AI spend limit | Yours: Anthropic Console. |
| 8. Sentry | Code ready. Yours: create the project, set the DSN. |
| 9. Run-through | Yours, with two accounts on a phone. |
| Google Play | Listing, screenshots and feature graphic drafted (`mobile/android/store/`). One swing screenshot needed from you. |
| App Store | Listing and iPhone screenshots drafted (`mobile/ios/store/`). Signing workflow ready (`.github/workflows/testflight.yml`); needs your four secrets. |
| Store payments | Option A built (PR #54). |

## What was checked

- **Production settings on Vercel.**
  - Set: Supabase, Stripe, the Anthropic key, `AI_MODEL=claude-sonnet-5` and `ENABLE_DEMO_MODE=false`.
  - Not set: `NEXT_PUBLIC_SENTRY_DSN`.
- **Production database.** Read-only requests with the public key:
  - Migrations 0001–0012 are applied.
  - **0013 is not.** The `claim_ai_answer` function is missing.
- **Live pages.** The home page, pricing, privacy, terms, sign-in and sign-up pages, signed out. Pricing shows $9.99 a month, which comes from Stripe.
- **AI calls.** The real model was called with the app's request settings. Answers finish normally. Ask Coach costs about half a cent an answer, and swing feedback about 3–5¢ a swing.
- **Not checked:** any signed-in page on production, because Claude can't sign in as you. Also not checked: whether Stripe is in test or live mode, and whether Supabase sends email through custom SMTP.

## Part 1: make the website real

### 1. Apply migration 0013 (5 minutes, do it today)

**Why:** without it, Ask Coach never calls the AI. Every question, even the first of the day, gets the rule-based answer and the note "You've used today's 5 AI coach answers".

1. Open Supabase, select the project, then **SQL Editor → New query**.
2. Paste all of `supabase/migrations/0013_ask_limit.sql`, then click **Run**.
3. Open a new query, paste all of `supabase/seed/seed.sql`, and click **Run**. It is safe to re-run. It makes sure all 30 practice tests exist.
4. **Check:** open Ask Coach and ask a question. You should get a written answer with no "used today's answers" note.

### 2. Move to paid hosting plans

- **Vercel:** the Hobby plan is for non-commercial use only. Upgrade the team to **Pro**, which costs about $20 a month per member.
- **Supabase:** Free projects pause after a week without traffic and have no daily backups. Upgrade to **Pro**, about $25 a month, which keeps daily backups for 7 days.
- Check both prices on vercel.com/pricing and supabase.com/pricing.

### 3. Domain: golfdoc.golf (bought 2026-12-14)

The code, the phone-app shells and the docs now use `https://www.golfdoc.golf`. What is left is yours, in this order:

1. **Vercel → Project → Settings → Domains:** done. `www.golfdoc.golf` is the primary domain and `golfdoc.golf` redirects to it (checked 2026-12-16). Keep it that way round: the phone apps, Android's app verification and the webhooks below all use `www`, and Stripe does not follow redirects. Keep the old `golf-ai-coach-alpha.vercel.app` listed, redirecting to the new domain.
2. **DNS, at the company where you bought the domain:** add the records Vercel shows. Usually an `A` record for `@` pointing to `76.76.21.21` and a `CNAME` for `www` pointing to `cname.vercel-dns.com`. Use the exact values Vercel shows for your project. It can take minutes to a few hours.
3. In **Supabase → Authentication → URL Configuration:**
   - Set the Site URL to `https://www.golfdoc.golf`.
   - Add `https://www.golfdoc.golf/auth/callback**` to the redirect URLs. Keep the old one until nobody uses it.
4. **Stripe → Developers → Webhooks:** point the endpoint at `https://www.golfdoc.golf/api/stripe/webhook`.
5. **RevenueCat → Integrations → Webhooks:** change the URL to `https://www.golfdoc.golf/api/revenuecat/webhook`.
6. In **App Store Connect**, use `https://www.golfdoc.golf/support`, `/privacy` and `/terms` for the Support, Privacy and Terms URLs.
7. **Android only:** `mobile/android` now points at the new domain, so rebuild the `.aab` before uploading it to Google Play. `assetlinks.json` is served by the site itself, so it works on the new domain as is.

### 4. Make sign-up emails reach everyone

Supabase's built-in mailer only sends to your project's team members. Strangers who sign up never get the confirmation email and can't reset a password.

1. Create an account with an email service such as Resend, Postmark or Amazon SES.
2. Verify your domain with it. Add the SPF, DKIM and DMARC DNS records it gives you.
3. In **Supabase → Authentication → Emails → SMTP Settings**, turn on custom SMTP and enter the service's details.
4. In **Supabase → Authentication → Sign In / Providers → Email**:
   - Turn **Confirm email** back on. It is off for now, so sign-up works without SMTP, and the app no longer offers to resend a confirmation email.
   - Set the minimum password length to **8**, to match the sign-up form.
5. In **Supabase → Authentication → Emails → Templates**, the links must be these, so they open in any browser (a reset asked for in the phone app is finished on the website):
   - Confirm sign up: `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email`
   - Reset password: `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset/confirm`
6. **Check:** sign up with an address that is not on your Supabase team, such as a second Gmail. Confirm it, then try **Forgot password**.

**Do not** turn on Supabase's CAPTCHA option yet. The app's forms don't send a CAPTCHA token, so every sign-in would fail. If you want bot protection, Claude can add Cloudflare Turnstile to the forms first.

### 5. Finish the privacy policy and terms

`/privacy` and `/terms` still show a "Draft for review" banner and bracketed placeholders. Send Claude these details, or edit `lib/legal.ts` yourself:

- **Company or legal name** (your own name if you sell as an individual).
- **Postal address.**
- **Support email.** Use one on your domain.
- **Governing law and courts**, for example "the laws of the State of California, courts of Santa Clara County".
- **Backup days:** 7 on Supabase Pro.
- **Refund policy.**
- **Minimum age:** currently 16.

Have a lawyer read both pages if you can. Then Claude sets `draft: false` and today's date, and the banner disappears.

This PR already fixes one false statement. The policy said Anthropic never receives video frames. Since PR #52 it does: six still frames per swing, to write the swing feedback.

### 6. Turn on real payments (Stripe live mode)

The Stripe keys in Vercel date from the Nov 3 billing setup, so they are almost certainly test keys. To check, open **Upgrade**: a test-mode checkout shows a "Test mode" badge.

**First, one test purchase:**

1. On the live site, click **Upgrade**.
2. Pay with card `4242 4242 4242 4242`, any future date and any CVC.
3. **Profile** should show Premium.
4. Click **Manage billing** and cancel. Profile should show "Premium ends …".

If any step fails, stop and tell Claude.

**Then switch to live:**

1. In the Stripe dashboard, finish account activation: business details, bank account and identity.
2. Turn off **Test mode**.
3. Create the **Premium** product with a **$9.99 monthly** price and the **Pro** product with its monthly price. Copy both `price_…` ids.
4. Go to **Developers → Webhooks → Add endpoint**:
   - URL: `https://<your domain>/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copy its signing secret (`whsec_…`). The live secret is different from the test one.
5. Go to **Settings → Billing → Customer portal** and save it in live mode. Allow cancelling, updating the payment method, and switching plans between Premium and Pro.
6. Set your public business name, statement descriptor and support email.
7. Decide on tax. To collect it, turn on Stripe Tax and tell Claude, because Checkout then needs `automatic_tax`.
8. In **Vercel → Settings → Environment Variables (Production)**, replace `STRIPE_SECRET_KEY` (`sk_live_…`), `STRIPE_PRICE_ID`, `STRIPE_PRO_PRICE_ID` and `STRIPE_WEBHOOK_SECRET`.
9. In the Supabase SQL editor, run `delete from public.subscriptions;` to remove the test-mode rows. A leftover test customer makes live checkout fail.
10. Redeploy in Vercel: **Deployments → … → Redeploy**.
11. Buy Premium once with your own card, then refund yourself in Stripe.

### 7. Cap the AI bill

1. In the Anthropic Console, under **Settings → Limits**, set a monthly spend limit for the workspace that holds the production key. For example, $100 to start.
2. Expected cost per player:
   - Ask Coach: about $0.005 an answer.
   - Swing feedback: about $0.03–0.05 a swing.
   - A Premium player who uses every allowance (100 swings and 50 answers a day) could cost about $12 a month, more than the $9.99 price. Most players will use far less.
   - If usage shows heavy users, lower Premium's 50 answers a day.

### 8. See errors when they happen

1. Create a free Sentry project for Next.js.
2. In Vercel, set `NEXT_PUBLIC_SENTRY_DSN` to its DSN, then redeploy.

Without it, failures such as the missing migration in step 1 go unnoticed.

### 9. Final run-through with two accounts

Use your account and the second test account from step 4, on a phone:

- **Sign-up:** sign up, confirm the email, and complete onboarding.
- **Swing:** record a swing and upload one. Each gets a score and written feedback.
- **Practice:** run a practice test.
- **Rounds:** log a round both ways (shot by shot and as a scorecard).
- **Ask Coach:** ask a question.
- **Isolation:** the second account must not see the first account's data.
- **Account deletion:** delete the second account from **Profile**.

### 10. Closed test with 10 Premium testers

`npm run testers` makes tester accounts that already have Premium, without
Stripe. Run it from the main checkout, where `.env.local` has the Supabase URL:

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY = "<Supabase → Project Settings → API → service_role>"
npm run testers -- you@gmail.com 10
```

- The accounts are `you+tester01@gmail.com` to `you+tester10@gmail.com`. Mail
  to them lands in your own inbox, so a tester who forgets a password asks you.
- They are confirmed already. Passwords go to `test-accounts.csv` (not
  committed); give each tester one line of it.
- The plan card says Premium is free for testing and shows no billing button.
- Before launch, take Premium back in the Supabase SQL editor:
  `update public.subscriptions set status = 'canceled' where stripe_customer_id like 'comp_%';`

Ask testers to try every area in step 9 and to report anything slow,
confusing or broken, with the screen and what they tapped.

## Part 2: Google Play (Android)

The app is built and signed: `Desktop\Golf AI Coach Android\golf-ai-coach-1.0.0.aab`. It targets Android 16 (API 36), which Play requires of new apps since 31 August 2026. **That file is out of date (2026-12-16):** the Android project now opens `www.golfdoc.golf` and starts on Home, so rebuild the `.aab` with the same signing key before uploading it (see `mobile/README.md`). The signing key is in `Documents\Golf AI Coach signing`. Back that folder up somewhere safe, because every future update must be signed with the same key.

Checked 2026-12-10. Do these in order:

1. **Before you start:** fill in `lib/legal.ts` (step 5). Play needs a working privacy policy URL, and the Help page's account-deletion section needs your support email.
2. **Create a Play Console account** at play.google.com/console. It costs $25 once and asks for ID verification.
   - **Personal account:** before the app can go public, it needs a **closed test with at least 12 testers, opted in for 14 days in a row**. Open tests don't count. Testers need Google accounts (their Gmail), which is separate from the app's own tester accounts in step 10.
   - **Organization account:** skips the closed test, but needs a D-U-N-S number, which can take weeks.
3. **Create the app:** name "GolfDoc: AI Golf Coach", app (not game), free. Then **Test and release → Closed testing → Create track**, upload the `.aab` and keep **Play App Signing** on. Play reads the package name `com.golfaicoach.app` from the file.
4. **Send Claude the app-signing SHA-256** from **Test and release → Setup → App signing** (the "App signing key certificate", not the upload key). It must be added to `assetlinks.json` and deployed before testers install, or the app shows a browser address bar.
5. **Store listing and App content:** every answer is in `mobile/android/store/listing.md`: texts, graphics, App access, Data safety, the account-deletion URL (`/support#delete-account`), Health apps, content rating and target audience. One swing screenshot from your own phone is still needed.
6. **In-app reporting:** Play's AI-generated content policy requires a way to report an offensive AI answer inside the app. Profile → Send feedback (PR #62, merged) is that way.
7. **Add 12 testers:** put their Gmail addresses in an email list on the closed-test track, roll out the release, and send them the opt-in link. Each one opts in, installs from Play, and keeps the app for the 14 days. Give them app accounts from step 10 too.
8. **Release:** after 14 days, apply for production access under **Dashboard**. Google asks how the test went. Then roll out to production, which goes to review.

Payments: the store apps don't sell Premium (option A below), which Play allows: an app may honour a subscription bought elsewhere as long as it doesn't link to or advertise another way to pay.

## Part 3: Apple App Store (iPhone)

Today's iPhone build is unsigned. It is only for sideloading and stops working after 7 days.

1. **Join the Apple Developer Program.** It costs $99 a year, as an individual or as an organization with a D-U-N-S number.
2. **Create an App Store Connect API key and add four GitHub secrets.** The steps are in `mobile/README.md` → "TestFlight and the App Store from Windows". Then **Actions → TestFlight → Run workflow** signs the app and uploads it. No Mac or password is needed.
3. **In App Store Connect, create the app** with bundle id `com.golfaicoach.app`.
4. **Listing:** everything is drafted in `mobile/ios/store/listing.md`: name, subtitle, keywords, description, App Privacy answers, reviewer notes, and four 6.9-inch screenshots. The app is iPhone-only, so no iPad screenshots are needed.
5. **App Review information:** give the reviewer the email and password of a working **Free** account with some data in it and allowance left. Apple rejects apps it cannot sign in to. A Premium account shows paid features that the app can't sell, which is the usual trigger for a 3.1.1 rejection. Paste the review notes from `listing.md`; they explain the AI consent sheet and that the app has no purchases.
6. **Two rejection risks to plan for:**
   - **Guideline 4.2, minimum functionality:** Apple rejects apps that are only a website in a wrapper. The camera recording and swing analysis help. If it is rejected, native additions such as push reminders or offline round logging are the usual fix.
   - **Payments:** the app no longer sells or links to Premium (option A). Apple can still ask for in-app purchase. See the next section.

## Selling Premium inside the store apps

Apple and Google take a fee on digital subscriptions sold inside their apps. Their rules differ by country. Pick one option before submitting:

- **A. The store apps don't sell (simplest).** Hide Upgrade and Pricing in the store apps. Players subscribe on the website, and Premium then works in the app too.
  - Small code change.
  - Widely used, but Apple can still ask for in-app purchase.
- **B. US-only launch, link out to the website.**
  - On US storefronts, Apple currently allows a button that opens your own checkout in Safari.
  - Google allows the same through its external content links program, which needs enrollment and charges its own fee.
  - Small code change.
- **C. In-app purchase:** Apple In-App Purchase plus Google Play Billing, for example through RevenueCat.
  - Allowed everywhere.
  - The stores take 15% under their small-business programs.
  - The biggest build: weeks, and native code in both apps.

Starting with A, and adding B or C if store sales matter, is the lowest-risk path.

**2026-12-13: option C is built for the iPhone** (see the update at the top). Android still uses option A.

**Option A is built.** Inside the store apps, every Upgrade, Manage billing and Pricing button or link is hidden (the `web-only` class, flagged in `app/layout.tsx`), and the iOS app no longer opens Stripe pages. Since 2026-12-09 the store apps also hide the upgrade popup, the "Upgrade to Premium …" sentences and the Premium badges. The database's limit message still contains the words. The app hides them on screen (`PlanMessage` in `components/billing/plan.tsx`), so no migration is needed. The website is unchanged.

**How Apple reads option A (checked 2026-12-09).** Guideline 3.1.1 requires in-app purchase to unlock features in an iOS app. 3.1.3(b) lets an app honour a subscription bought on the web only if it is *also* sold by in-app purchase. In practice, Apple usually approves a free app with a fully usable free plan and no calls to action at all, the same position that settled the HEY dispute in 2020. That is why the store apps now show no prices, buttons, popups or sales sentences, and why the reviewer should get a Free account. The risk is real, not theoretical: a reviewer can still reject under 3.1.1 because Premium features unlock with no in-app purchase.

**If Apple rejects under 3.1.1, the recommendation:**

1. **Fastest: option B on the US storefront only.** Since the May 2025 court order in Epic v. Apple, US-storefront apps may link to an outside checkout with no Apple fee. The change here is small: show the Upgrade button in the iOS app, and the shell already opens `checkout.stripe.com` in Safari, because it is not in `allowNavigation`. Set availability to the US only in App Store Connect. Check the current guideline text first; this area is still being litigated.
2. **Worldwide: option C, Apple in-app purchase.** That means a Premium subscription product in App Store Connect, the Paid Apps agreement with banking and tax, a StoreKit plugin in the iOS shell (RevenueCat's Capacitor plugin is the usual route), App Store Server Notifications to a new webhook that writes `subscriptions` (a migration, since rows are keyed by Stripe customer today), Restore Purchases, and the subscription terms that 3.1.2 requires. Allow 1–2 weeks of work. It needs a Mac or the TestFlight workflow plus a sandbox tester to test. Apple takes 15% under its Small Business Program.

## Decisions only you can make

1. **Domain:** keep the vercel.app address or buy one (step 3).
2. **Legal details** (step 5).
3. **Tax collection and refund policy** (steps 5 and 6).
4. **Play account type:** personal (12 testers for 14 days) or organization (D-U-N-S).
5. **Store payments:** option A is built. Switch to B or C only if store sales matter.
6. **Premium's AI answers:** keep 50 a day or lower it (step 7).

## What stays as it is

- **Demo mode** (`ENABLE_DEMO_MODE`): a switch for local development only. It runs only when Supabase is not configured, so production can't reach it. The unit tests use its in-memory store.
- **Score calibration** (`/swing/calibrate`): returns 404 outside `npm run dev`.
