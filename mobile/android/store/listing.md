# Google Play store listing (draft)

Paste these into **Play Console → Grow users → Store presence → Main store listing**. Every claim matches what the app does today (see `components/landing/copy.ts`). Nothing here mentions buying Premium: the store app doesn't sell it (option A in `docs/launch-checklist.md`), and Play doesn't allow pointing players to another way to pay.

## App name (30 characters max)

Golf AI Coach: Swing & Stats

## Short description (80 characters max)

Film your swing, log your rounds, and know the one thing to fix first.

## Full description (4000 characters max)

Golf AI Coach reads your swing videos, practice tests and rounds, and tells you the one thing to fix first.

SWING LAB
Film a swing on your phone, face on or down the line. Your body is tracked frame by frame and the swing is scored out of 10 on five checks. The coach then reads six frames of it with the measurements and tells you what to fix first, with drills for it. A trend line shows whether it is getting better.

PRACTICE YOU CAN MEASURE
Thirty practice tests for the range, chipping and putting. Your recent rounds decide which come first, and each test's target tightens as you improve. Pick 15, 30 or 60 minutes and the session is built for you.

EVERY ROUND, READ
Log a round shot by shot, or as a live scorecard that saves each hole as you go. See fairways, greens, putts and scrambling, your handicap over time, and strokes gained by club, distance and lie.

ASK THE COACH
Ask anything about your game. The coach answers from your own rounds, swings and practice, not generic tips.

YOUR DATA STAYS YOURS
Download everything you've recorded, or delete your account and all of it from Profile at any time.

## Category and tags

- Category: **Sports**
- Tags: Golf, Sports coaching, Fitness tracking

## Graphics (in this folder)

| Play asks for | File | Size |
|---|---|---|
| App icon | `../store_icon.png` | 512 × 512 |
| Feature graphic | `feature-graphic.png` | 1024 × 500 |
| Phone screenshots (2–8) | `1-practice.png`, `2-round.png`, `3-strokes-gained.png`, `4-handicap.png` | 1080 × 1920 |

The screenshots use the app's demo player, Alex Mercer, who is made up. **A swing screenshot is missing**, and the swing is the main feature. The demo player has no swing video, and a tour pro's clip can't go in a store listing. Analyse one of your own swings on your phone, take a screenshot of the result, and send it to Claude. Claude frames it like the others with `frame.html` and `shoot.mjs` (headless Chrome).

## App content answers

- **Privacy policy:** `https://<domain>/privacy`. The draft banner must be gone first (launch checklist step 5).
- **Ads:** none.
- **App access:** everything is behind sign-in. Give the reviewer a working test account with some rounds and a swing in it.
- **Target audience:** 16 and over. Matches the terms.
- **Content rating:** answer "no" to every questionnaire item; it's a sports utility with no user-to-user chat.
- **Data safety:**

| Data | Collected | Why | Shared |
|---|---|---|---|
| Email address, name | Yes | Account | No |
| Photos and videos (swing clips; six still frames per swing go to Anthropic to write the feedback) | Yes | App functionality | Processed by a service provider, not shared |
| App activity (rounds, practice, questions to the coach) | Yes | App functionality | Questions and stats are processed by Anthropic, not shared |
| Purchase history | Yes, website purchases only | Account | No |
| Crash logs (once Sentry is on) | Yes | Diagnostics | No |

  Data is encrypted in transit. Players can ask for deletion, and can delete their account themselves under **Profile → Delete account**. Account deletion URL: `https://<domain>/profile`.
