import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * APP_BUNDLE=1 (npm run build:app, scripts/build-app.ts) builds the phone
 * app's screens as static files instead of the website:
 *
 * - only the generated *.app.tsx pages count, so API routes and middleware stay out;
 * - every "use server" export becomes a call to /api/app on the live server
 *   (scripts/app-actions-loader.cjs);
 * - a module with a *.app.ts(x) sibling is swapped for it, such as the
 *   repository's database client (lib/db/client.app.ts).
 */
const APP = process.env.APP_BUNDLE === "1";
const ACTIONS_LOADER = fileURLToPath(new URL("./scripts/app-actions-loader.cjs", import.meta.url));
const PAGE_LOADER = fileURLToPath(new URL("./scripts/app-page-loader.cjs", import.meta.url));

/** @type {import('next').NextConfig} */
const website = {
  // No other site may frame the app: a hidden frame could trick a signed-in
  // player into pressing Delete account or a billing button.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

/** @type {import('next').NextConfig} */
const phoneApp = {
  output: "export",
  distDir: ".next-app",
  // Two entries on purpose: Next passes a one-entry list to its app loader as a
  // bare string and then looks for "pageapp.tsx".
  pageExtensions: ["app.tsx", "app.ts"],
  images: { unoptimized: true },
  // Demo builds only (testing the app without an account); unset in a real build.
  env: { ENABLE_DEMO_MODE: process.env.ENABLE_DEMO_MODE ?? "" },
  // The website's build checks the same code.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  webpack(config, { webpack, isServer }) {
    // Screens hash what the server hashed, with the same SHA-256.
    if (!isServer) {
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:crypto$/, fileURLToPath(new URL("./lib/app-bundle/node-crypto.ts", import.meta.url))));
    }
    config.module.rules.unshift(
      { test: /[\\/]app[\\/][\w-]*actions\.ts$/, enforce: "pre", use: [{ loader: ACTIONS_LOADER }] },
      { test: /[\\/]app[\\/](.+[\\/])?(page|layout)\.tsx$/, enforce: "pre", use: [{ loader: PAGE_LOADER }] },
    );
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(/[\\/](lib|components)[\\/].+\.tsx?$/, (data) => {
        const file = data.createData?.resource;
        if (!file || /\.app\.tsx?$/.test(file)) return;
        const swapped = file.replace(/\.(tsx?)$/, ".app.$1");
        if (existsSync(swapped)) {
          data.createData.resource = swapped;
          data.createData.userRequest = swapped;
        }
      }),
    );
    return config;
  },
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  typedRoutes: false,
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  ...(APP ? phoneApp : website),
};
export default nextConfig;
