# GolfDoc on phones

Both **phone apps carry their screens inside them**: the website's pages, built as static
files by `npm run build:app` into `mobile/www` (git-ignored). They open without loading
a website. They read the player's own data from Supabase on the phone, and send anything
that needs the server (Claude, billing, plan limits) to `POST /api/app` on
https://www.golfdoc.golf. So a change to the screens reaches phones only with a new
store build. A change to the server side (actions, AI, limits) still reaches them with a web deploy.

The iPhone and Android apps are both [Capacitor](https://capacitorjs.com) 8 projects
(`mobile/ios`, `mobile/android`) serving the same `mobile/www`.

## How the app build works

`scripts/build-app.ts` runs `next build` with `APP_BUNDLE=1` (`next.config.mjs`):

- Each async server page gets two generated files beside it (`page.app.tsx`,
  `page.client.app.tsx`, git-ignored and removed afterwards). The page's own function then
  runs on the phone (`lib/app-bundle/app-page.tsx`). `redirect()` and `notFound()` work as on
  the server, and the page loads again after any action.
- Pages with a `[param]` are exported once, with `_` in its place (`/rounds/_/play`). The app
  maps `/rounds/8f3c/play` onto that file and reads the real id from the address
  (`lib/app-bundle/routes.ts`).
- Every `"use server"` export becomes a call to `/api/app` with the player's token
  (`lib/app-bundle/call.ts`, `scripts/app-actions-loader.cjs`). Calls in
  `app/read-actions.ts` change nothing, so they don't reload the screens.
- A module with a `*.app.ts(x)` sibling is swapped for it. That is how the database client,
  the AI provider, Stripe and the Claude-written read-outs run on the phone.
- CI runs `npm run build:app` on every pull request. A page that only works on a server
  (a `node:` import, a nested async server component) breaks it there first.

Try the screens in a browser without an account: build in demo mode, then run the dev
server (`golf-demo-server` in `.claude/launch.json`) and `node scripts/serve-app.mjs`, which
answers like the phone does. Stop the dev server while building. Both use `.next*` folders.

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL=""; $env:NEXT_PUBLIC_SUPABASE_ANON_KEY=""; $env:ENABLE_DEMO_MODE="true"; $env:NEXT_PUBLIC_APP_SERVER="http://localhost:3000"; npm run build:app
```

In demo mode the phone and the dev server keep separate demo data, so a change saved on
one isn't seen on the other. A real build reads the same database on both.

The iOS workflows build the screens from these repository **Actions variables**
(GitHub → Settings → Secrets and variables → Actions → Variables). All of them are
public values that the website already ships:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (required)
- `NEXT_PUBLIC_REVENUECAT_IOS_KEY` (App Store purchases)
- `NEXT_PUBLIC_AI_MODEL` (must equal `AI_MODEL` in Vercel, or the app misses saved coaching)
- `NEXT_PUBLIC_SENTRY_DSN` (optional)

| | How | Why |
|---|---|---|
| Android | Capacitor app with the screens bundled in (`mobile/android`, `mobile/www`) | Same screens as the iPhone app; builds on Windows. |
| iOS | Capacitor app with the screens bundled in (`mobile/ios`, `mobile/www`) | Opens without loading a website, which App Review asks of an app. GitHub's macOS runners build it (no Mac needed). |
| iOS today | Add to Home Screen from Safari | Free, no Mac or Apple account, and it opens full screen. |

## Android

`mobile/android` holds a Capacitor 8 project (the Gradle project is in `mobile/android/android`).
It serves the screens from `mobile/www` at `https://localhost`, which `/api/app` accepts
(`app/api/app/route.ts`). Like the iPhone app it serves `index.html` for any address
without a file extension, so a reload lands back where the player was
(`lib/app-bundle/routes.ts`). It sells nothing: without the purchases plugin the screens
get the no-selling flag (`app/layout.tsx`).

### Install the APK

1. Copy `golf-ai-coach-<version>.apk` to the phone. Builds made on this PC are copied to
   `C:\Users\New Owner\Desktop\Golf AI Coach Android\`.
2. Open it on the phone and allow "Install unknown apps" for the app you opened it with.
3. Launch **GolfDoc**.

It installs over the old website-window (TWA) app: same package, same key, higher
`versionCode`.

### Signing key

The key is **not** in git. It lives at
`C:\Users\New Owner\Documents\Golf AI Coach signing\`:

- `golf-ai-coach.keystore`: alias `golf-ai-coach`, PKCS12
- `README.txt`: the password (one password for both the keystore and the key)

Back that folder up. Updates to an installed app must be signed with the same key.

### Rebuild (Windows)

You need Node, JDK 21 (`C:\Program Files\Java\jdk-21.0.10`) and the Android SDK
(`%LOCALAPPDATA%\Android\Sdk`, platform 36). Build the screens first, at the repository
root, with the real Supabase values in `.env.local` (`ENABLE_DEMO_MODE=false`):

```powershell
npm ci; npm run build:app
```

Then copy them into the Android project and build. `gradlew` signs the release build
when `GOLFDOC_KEYSTORE` is set, and leaves it unsigned otherwise.

```powershell
cd mobile\android; npm ci; npx cap sync android; cd android
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21.0.10"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=C:\Temp"
$env:GOLFDOC_KEYSTORE = "C:\Users\New Owner\Documents\Golf AI Coach signing\golf-ai-coach.keystore"
$env:GOLFDOC_KEYSTORE_PASSWORD = "<password from README.txt>"
.\gradlew.bat assembleRelease bundleRelease
```

This writes `app\build\outputs\apk\release\app-release.apk` and
`app\build\outputs\bundle\release\app-release.aab`. Both are git-ignored.

Before shipping an update, raise `versionCode` (and `versionName`) in
`mobile/android/android/app/build.gradle`.

Traps on this machine:

- **Java fails with "Unable to establish loopback connection"** when the temp path is
  long (it is, under this app's sessions). `JAVA_TOOL_OPTIONS` above points it at
  `C:\Temp`; any short folder that exists works.
- Bubblewrap's traps (short paths for the JDK and keystore, a junction folder for the SDK)
  no longer apply: Gradle handles the spaces in these paths. `%USERPROFILE%\.bubblewrap`
  can be deleted.

### Google Play

Upload `app-release.aab`. With Play App Signing (the default), Google re-signs the app
with its own key; that's fine, nothing in the app checks it.
`public/.well-known/assetlinks.json` only mattered to the old TWA app. Keep it while
players may still have that version installed.

## iOS

### Today, without a Mac: Add to Home Screen

In Safari on the iPhone, open the site, then tap **Share → Add to Home Screen**. The
site already ships what iOS needs:

- a 180×180 opaque `apple-touch-icon`
- `apple-mobile-web-app-capable` and the title "GolfDoc"
- a `black-translucent` status bar with `viewport-fit=cover`
- a manifest with `display: standalone`

Camera recording, uploads and MediaPipe work there as they do in Safari.

### The App Store app: needs a Mac and an Apple account

`mobile/ios` holds a Capacitor 8 project. It serves the screens from `mobile/www`
(`webDir`), so build them first with `npm run build:app` at the repository root. It has camera, microphone and photo-library
permission text, the app icon and a launch screen, and it uses Swift Package Manager, so
no CocoaPods are needed. CI builds an unsigned iPhone `.ipa` whenever `mobile/ios` changes
(`.github/workflows/ios.yml`).

On a Mac with Xcode 16 or newer:

```sh
npm ci && npm run build:app
cd mobile/ios
npm ci
npx cap sync ios
npx cap open ios
```

In Xcode, select the **App** target → Signing & Capabilities, and choose your Team.

- **Free Apple ID:** plug in the iPhone and press Run. The install expires after 7 days.
- **Apple Developer Program ($99/yr):** use Product → Archive → Distribute App → App
  Store Connect, then TestFlight or App Review.

### TestFlight and the App Store from Windows

`.github/workflows/testflight.yml` signs the app and uploads it to App Store Connect on a
GitHub macOS runner. It needs the Apple Developer Program and four repository secrets
(GitHub → Settings → Secrets and variables → Actions):

1. In App Store Connect → Users and Access → Integrations → **App Store Connect API**,
   create a Team key with the **Admin** role (cloud signing needs it). Download the
   `.p8` file; Apple only lets you download it once.
2. Add the secrets:
   - `ASC_KEY_ID`: the key's Key ID.
   - `ASC_ISSUER_ID`: the Issuer ID shown above the keys list.
   - `ASC_KEY_P8`: the whole text of the `.p8` file, including the BEGIN and END lines.
   - `APPLE_TEAM_ID`: Membership details → Team ID, at developer.apple.com/account.
3. Create the app in App Store Connect (bundle id `com.golfaicoach.app`), then run
   **Actions → TestFlight → Run workflow**. The build appears under TestFlight after
   Apple processes it, usually within 30 minutes.

The run number is the build number, so every run is a new build. The app is iPhone-only
(no iPad screenshots needed) and declares that it uses no non-exempt encryption, so
uploads skip the export compliance question.

### Your own iPhone from Windows, with a free Apple ID

CI builds an unsigned `golf-ai-coach-unsigned.ipa`. Find it in GitHub → Actions → **iOS
shell** → the latest run → Artifacts. To build a fresh one, use **Run workflow** on the
same page. [Sideloadly](https://sideloadly.io) signs it with your Apple ID as it
installs it:

1. On the PC, install iTunes and iCloud from apple.com (not the Microsoft Store
   versions), then Sideloadly.
2. Plug in the iPhone, unlock it and tap **Trust**.
3. In Sideloadly, pick the `.ipa`, enter your Apple ID and press Start. Sideloadly is a
   third-party tool, so a spare Apple ID is the safer choice.
4. On the iPhone, open Settings → General → VPN & Device Management and trust your
   Apple ID. On iOS 16+, also turn on Settings → Privacy & Security → Developer Mode
   (the phone restarts).

A free Apple ID's install stops opening after **7 days**. Re-run Sideloadly to renew
it; nothing in the app is lost. A free ID can hold 3 such apps at a time.

### Before submitting to the App Store

- **Guideline 4.2, minimum functionality.** Apple rejects apps that are "just a
  website". The camera-driven swing analysis helps, but expect questions.
- **Guideline 3.1.1, in-app purchase.** The iPhone app sells Premium and Pro with Apple
  In-App Purchase through RevenueCat (`@revenuecat/purchases-capacitor`, already in
  `package.json` and `Package.swift`). The site shows the App Store buttons once it sees the
  plugin and `NEXT_PUBLIC_REVENUECAT_IOS_KEY` is set. Before that, and in the Android app,
  nothing is sold. Setup: "App Store in-app purchase" in `docs/launch-checklist.md`.
- **Email links.** Sign-up confirmation and password-reset links open in Safari, not the
  app. The player then signs in inside the app with their password. Making them open the
  app needs Universal Links (an `apple-app-site-association` file plus an Associated
  Domains entitlement).
