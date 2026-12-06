# App Store listing (draft)

Paste these into **App Store Connect → the app → App Store** (version page) and **App Information**. Every claim matches what the app does today (see `components/landing/copy.ts`). Nothing mentions buying Premium: the iOS app doesn't sell it (option A in `docs/launch-checklist.md`), and outside the US Apple rejects apps that point to another way to pay.

## App Information

- **Name (30 max):** Golf AI Coach. App Store names are unique; if it's taken, try "Golf AI Coach: Swing & Stats".
- **Subtitle (30 max):** Swing score, rounds, practice
- **Primary category:** Sports. **Secondary:** Health & Fitness.
- **Bundle ID:** com.golfaicoach.app
- **Content rights:** the app shows no third-party content.
- **Age rating:** answer "None" to every content item and "No" to unrestricted web access (the app only opens its own site). It does include an AI assistant that answers golf questions, if the questionnaire asks. Apple's rating comes out lowest; the terms' minimum age of 16 is set separately and still applies.

## Version page

**Promotional text (170 max):**
Film a swing and get it scored out of 10, with the one thing to fix first and drills for it.

**Keywords (100 max, commas, no spaces after them):**
golf,swing,analyzer,handicap,strokes gained,scorecard,practice,drills,coach,tracker,putting

**Description (4000 max):** the same text as Google Play's full description in `mobile/android/store/listing.md`.

**Support URL:** `https://<domain>/privacy` (it lists the support email once `lib/legal.ts` is filled in).
**Privacy Policy URL:** `https://<domain>/privacy`
**Copyright:** 2026 [Company legal name]

**Screenshots, iPhone 6.9-inch (1320 × 2868):** `1-practice.png`, `2-round.png`, `3-strokes-gained.png`, `4-handicap.png` in this folder. As on Play, a swing screenshot from your own phone would be the strongest first image; Claude frames it with `mobile/store-art/`. The app is iPhone-only, so no iPad screenshots are needed.

## App Privacy

Data is collected and linked to the player's identity. None of it is used for tracking.

| Apple's type | Collected for | Notes |
|---|---|---|
| Contact Info → Email Address, Name | App Functionality | The account |
| User Content → Photos or Videos | App Functionality | Swing clips; six still frames per swing go to Anthropic to write the feedback |
| User Content → Other User Content | App Functionality | Rounds, practice results, questions to the coach |
| Purchases → Purchase History | App Functionality | Website subscriptions only |
| Diagnostics → Crash Data | App Functionality | Only once Sentry is set up (launch checklist step 8) |

## App Review information

- **Sign-in:** the email and password of a working account with a few rounds, a practice session and a swing in it. Apple rejects apps it can't sign in to. Make it Premium (website purchase, or set it in Supabase) so the reviewer sees everything.
- **Notes for the reviewer (paste):**

  Golf AI Coach analyses golf swings and rounds. To see the main feature, tap the camera tab and record or choose a swing video. The app tracks the golfer's body frame by frame on the device, scores the swing out of 10, and an AI coach writes what to fix first with drills. The camera, microphone and photo library are used only for swing videos. Rounds can be logged shot by shot or as a scorecard, and the practice tab builds sessions from the player's weakest area. Accounts can be deleted under Profile → Delete account.

## Rejection risks

- **4.2 minimum functionality:** the app loads the website. The camera recording and on-device swing tracking are its strongest answer. If it's rejected anyway, the usual fix is native additions such as push reminders.
- **3.1.1 / 3.1.3 payments:** the app sells nothing and never mentions where to buy. Apple can still ask for in-app purchase for a digital subscription. If it does, the options are B (US link-out) or C (in-app purchase) in the launch checklist.
