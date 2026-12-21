/**
 * Phone app build only (next.config.mjs): the website's pages run on the
 * phone as client code (lib/app-bundle/app-page.tsx), where Next forbids
 * route settings such as `metadata` and `dynamic`. They mean nothing in a
 * static app, so their exports go. The root layout keeps its own: the app's
 * root layout re-exports them on the server side.
 */
const path = require("node:path");

const SETTINGS = /^export (const (?:metadata|viewport|dynamic|dynamicParams|maxDuration|revalidate|runtime|fetchCache|preferredRegion)\b|(?:async )?function generate(?:Metadata|Viewport)\b)/gm;

module.exports = function appPageLoader(source) {
  if (this.resourcePath === path.join(this.rootContext, "app", "layout.tsx")) return source;
  return source.replace(SETTINGS, "$1");
};
