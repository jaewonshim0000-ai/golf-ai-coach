# App Store listing (draft)

Paste these into **App Store Connect → the app → App Store** (version page) and **App Information**. Every claim matches what the app does today (see `components/landing/copy.ts`). The iPhone app sells Premium and Pro only through Apple In-App Purchase (see "App Store in-app purchase" in `docs/launch-checklist.md`), and nothing in it points to another way to pay.

## App Information

- **Name (30 max):** GolfDoc. App Store names are unique; if it's taken, try "GolfDoc: AI Golf Coach".
- **Subtitle (30 max):** Swing score, rounds, practice
- **Primary category:** Sports. **Secondary:** Health & Fitness.
- **Bundle ID:** com.golfaicoach.app
- **Content rights:** the app shows no third-party content.
- **Age rating:** answer "None" to every content item and "No" to unrestricted web access (the app only opens its own site). Answer "No" to user-generated content shared with others, messaging and advertising: nothing a player adds is shown to anyone else. If the questionnaire asks about AI assistants or chatbots, say yes: Ask Coach answers golf questions from the player's own data. The terms require players to be 16 or older, so pick **16+** where Apple lets you choose a higher rating than the one it computes. A lower store rating with a 16+ sign-up rule invites complaints from parents and reviewers.

## Version page

**Promotional text (170 max):**
Film a swing and get it scored out of 10, with the one thing to fix first and drills for it.

**Keywords (100 max, commas, no spaces after them):**
golf,swing,analyzer,handicap,strokes gained,scorecard,practice,drills,coach,tracker,putting

**Description (4000 max):** the same text as Google Play's full description in `mobile/android/store/listing.md`.

**What's New in 1.0.2** (required for every update):
- Premium and Pro are now available in the app.
- Your round summary now compares you with players at your own level.
- Practice test buttons fit properly on smaller phones.
- Clearer steps for confirming your email and signing in.
- Fixed a few golfer pictures.

**Support URL:** `https://<domain>/support` (the Help page: the support email from `lib/legal.ts`, plus answers on swings, passwords, AI coaching, data export and account deletion).
**Privacy Policy URL:** `https://<domain>/privacy`
**Copyright:** 2026 [Company legal name]

**Screenshots, iPhone (1206 � 2622):** `1-practice.png`, `2-rounds.png`, `3-strokes-gained.png`, `4-numbers.png` in this folder. App Store Connect's slot for iPhones with a 15.9 cm display ("Dynamic Island supported iPhone, Medium display") takes 1206 � 2622, and Apple scales them for other sizes. They come from the demo player, Alex Mercer, who is made up. Regenerate them with `mobile/store-art/shoot.mjs` (headless Chrome on port 9333 and `npm run dev` with `ENABLE_DEMO_MODE=true`): shoot the screens at `402 874 3`, then frame them with `frame.html` at `1080 2348 1.1166667`. A swing screenshot from your own phone would be the strongest first image. The app is iPhone-only, so no iPad screenshots are needed.

## App Privacy

Data is collected and linked to the player's identity. None of it is used for tracking. The app asks before any of it goes to Anthropic (the AI consent sheet, App Review 5.1.2(i)), and Profile → AI coaching turns that off again.

| Apple's type | Collected for | Notes |
|---|---|---|
| Contact Info → Email Address, Name | App Functionality | The account |
| User Content → Photos or Videos | App Functionality | Swing clips; six still frames per swing go to Anthropic to write the feedback |
| User Content → Other User Content | App Functionality | Rounds, practice results, questions to the coach |
| Purchases → Purchase History | App Functionality | App Store subscriptions, checked through RevenueCat, and website subscriptions |
| Identifiers → User ID | App Functionality | The account's ID, which RevenueCat keeps purchases under |
| Diagnostics → Crash Data | App Functionality | Only once Sentry is set up (launch checklist step 8) |

## App Review information

- **Sign-in:** the email and password of a working **Free** account with a few rounds, a practice session and a swing in it, and allowance left. Apple rejects apps it can't sign in to, and a Free account lets the reviewer buy Premium or Pro with their sandbox Apple ID.
- **In-App Purchases:** on the version page, under **In-App Purchases and Subscriptions**, add both subscriptions so they are reviewed with the app. Apple only takes an app's first subscriptions together with a new app version, so one submission must hold four items: the version, Premium Monthly, Pro Monthly and the GolfDoc subscription group. 1.0 and 1.0.1 went in with the app alone, so neither plan could be bought. Each needs a display name, a description and a review screenshot (the Plans screen in the app).
- **Notes for the reviewer (paste):**

  GolfDoc analyses golf swings and rounds. To see the main feature, tap the camera tab and record or choose a swing video. The app tracks the golfer's body frame by frame on the device, scores the swing out of 10, and an AI coach writes what to fix first with drills. The camera, microphone and photo library are used only for swing videos. Rounds can be logged shot by shot or as a scorecard, and the practice tab builds sessions from the player's weakest area.

  AI: before anything about the player is sent to our AI provider (Anthropic), the app asks for permission in a sheet that says what is sent. Players who decline still get coaching, written by the app's own rules. The choice can be changed under Profile → AI coaching.

  Purchases: Premium and Pro are monthly auto-renewing subscriptions sold only through In-App Purchase, on Profile → Plan and the Plans screen, with Restore purchases on both. The terms of use (EULA) are at /terms and linked beside every subscription offer. Accounts can be deleted under Profile → Delete account. Help and contact details are under Profile → Help.

## Rejection risks

- **4.2 minimum functionality:** the app loads the website. The camera recording and on-device swing tracking are its strongest answer. If it's rejected anyway, the usual fix is native additions such as push reminders.
- **3.1.1 / 3.1.2 payments:** the iPhone app sells by In-App Purchase only; no Stripe button, price or link shows there. 3.1.2 needs the renewal terms, a terms of use link and a privacy link next to the offer (the app shows them under every Upgrade button), and a Terms of Use (EULA) link in the App Store description or the EULA field: add `https://<domain>/terms` to the end of the description.
- **5.1.2(i) third-party AI:** handled by the consent sheet; mention it in the review notes (above).
- **2.1 completeness:** the Help, privacy and terms pages must not show `[bracketed]` placeholders when you submit. Fill in `lib/legal.ts` first.

**Header image (optional, 5244 x 2950):** `header.png`. Regenerate from `mobile/store-art/header.html`: render at scale 3 with a 1748 x 984 window, then crop to 5244 x 2950.
