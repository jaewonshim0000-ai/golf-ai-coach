import type { Metadata, Viewport } from "next";
import { Anton, Inter_Tight } from "next/font/google";

import { RESUME } from "@/lib/app-bundle/routes";
import { APP_STORE_ID } from "@/lib/billing/plans";
import { THEME_COLOR, THEME_KEY } from "@/lib/theme";
import "./globals.css";

/**
 * The two faces the design is built on: Anton for headings, Inter Tight for
 * everything else. next/font self-hosts both, so there is no render-blocking
 * request to Google and no layout shift.
 */
const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-inter-tight",
  display: "swap",
});

/** What search results and link previews say; the landing page's own words. */
const DESCRIPTION =
  "GolfDoc reads your swing videos, practice tests and rounds, and tells you the one thing to fix first.";

export const metadata: Metadata = {
  title: {
    default: "GolfDoc",
    template: "%s · GolfDoc",
  },
  description: DESCRIPTION,
  // The image is app/opengraph-image.png; on Vercel, Next resolves its URL against the production domain.
  openGraph: { type: "website", siteName: "GolfDoc", title: "GolfDoc", description: DESCRIPTION },
  manifest: "/manifest.webmanifest",
  applicationName: "GolfDoc",
  appleWebApp: { capable: true, title: "GolfDoc", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // Safari on iPhone shows its own "GolfDoc on the App Store" banner; no other browser, nor the app itself, does.
  itunes: { appId: APP_STORE_ID },
  // Next only emits mobile-web-app-capable; older iOS needs Apple's name for
  // Add to Home Screen to open full screen with the status bar style above.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#141612",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Flags the store apps before first paint, so `.web-only` purchase buttons
 * never flash. Both Capacitor shells inject window.Capacitor (the old
 * Android TWA opened with an android-app:// referrer); sessionStorage keeps the flag for the rest
 * of the app's session, which the website in a browser tab never shares.
 *
 * The iPhone app sells with Apple In-App Purchase once it has the purchases
 * plugin and RevenueCat's key is set: it gets data-ios-app instead, which
 * shows the selling and swaps Stripe for the App Store (globals.css). An
 * older build without the plugin, or no key, keeps the no-selling flag.
 */
const IAP = Boolean(process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY);
/** The light/dark pick from Profile > Settings, applied before first paint (components/layout/theme-choice.tsx). */
const THEME = `try{if(localStorage.getItem("${THEME_KEY}")==="light"){document.documentElement.dataset.theme="light";document.addEventListener("DOMContentLoaded",function(){var m=document.querySelector('meta[name="theme-color"]');if(m)m.content="${THEME_COLOR.light}"})}}catch(e){}`;
const STORE_APP = `try{var s=sessionStorage,c=window.Capacitor;if(${IAP}&&c&&(c.PluginHeaders||[]).some(function(p){return p.name==="Purchases"}))s.storeApp="ios";else if(!s.storeApp&&(document.referrer.indexOf("android-app://com.golfaicoach.app")===0||c))s.storeApp=1;if(s.storeApp)document.documentElement.setAttribute(s.storeApp==="ios"?"data-ios-app":"data-store-app","")}catch(e){}`;

/**
 * Tapping a number box selects the whole number, so typing replaces it and one
 * Backspace clears it. Without this a tap drops the caret mid-number on a
 * small box and "250" typed over 389 reads 25089. Re-selected on the tap's own
 * click, because the mouseup that follows focus collapses the selection.
 */
const SELECT_NUMBERS = `(function(){var f=null;function n(t){return t&&t.tagName==="INPUT"&&t.type==="number"}document.addEventListener("focusin",function(e){if(n(e.target)){f=e.target;f.select()}});document.addEventListener("click",function(e){if(e.target===f)f.select();f=null})})()`;

/** The phone app's own build (scripts/build-app.ts), which serves this page for any address it is reloaded at. */
const APP_BUNDLE = process.env.NEXT_PUBLIC_APP_BUNDLE === "1";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script above adds an attribute React didn't render.
    <html lang="en" className={`${anton.variable} ${interTight.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${APP_BUNDLE ? RESUME : ""}${STORE_APP};${SELECT_NUMBERS};${THEME}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
