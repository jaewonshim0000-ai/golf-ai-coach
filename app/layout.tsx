import type { Metadata, Viewport } from "next";
import { Anton, Inter_Tight } from "next/font/google";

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
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter-tight",
  display: "swap",
});

/** What search results and link previews say; the landing page's own words. */
const DESCRIPTION =
  "Golf AI Coach reads your swing videos, practice tests and rounds, and tells you the one thing to fix first.";

export const metadata: Metadata = {
  title: {
    default: "Golf AI Coach",
    template: "%s · Golf AI Coach",
  },
  description: DESCRIPTION,
  // The image is app/opengraph-image.png; on Vercel, Next resolves its URL against the production domain.
  openGraph: { type: "website", siteName: "Golf AI Coach", title: "Golf AI Coach", description: DESCRIPTION },
  manifest: "/manifest.webmanifest",
  applicationName: "Golf AI Coach",
  appleWebApp: { capable: true, title: "Golf Coach", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // Next only emits mobile-web-app-capable; older iOS needs Apple's name for
  // Add to Home Screen to open full screen with the status bar style above.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ece9e0" },
    { media: "(prefers-color-scheme: dark)", color: "#12140f" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Flags the store apps before first paint, so `.web-only` purchase buttons
 * never flash. Android's TWA opens with an android-app:// referrer, the iOS
 * shell injects window.Capacitor; sessionStorage keeps the flag for the rest
 * of the app's session, which the website in a browser tab never shares.
 */
const STORE_APP = `try{var s=sessionStorage;if(s.storeApp||document.referrer.indexOf("android-app://com.golfaicoach.app")===0||window.Capacitor){s.storeApp=1;document.documentElement.setAttribute("data-store-app","")}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script above adds an attribute React didn't render.
    <html lang="en" className={`${anton.variable} ${interTight.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: STORE_APP }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
