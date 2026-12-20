/**
 * Phone app build only (next.config.mjs): a "use server" module becomes calls
 * to the same actions on the live server, through /api/app
 * (lib/app-bundle/call.ts). The app has no server of its own to run them on.
 */
module.exports = function appActionsLoader(source) {
  const names = [...source.matchAll(/^export async function (\w+)/gm)].map((match) => match[1]);
  // app/read-actions.ts changes nothing, so its answers never reload the screens.
  const reads = /[\\/]read-actions\.ts$/.test(this.resourcePath);
  return [
    'import { callAction } from "@/lib/app-bundle/call";',
    ...names.map((name) => `export const ${name} = (...args) => callAction(${JSON.stringify(name)}, args${reads ? ", true" : ""});`),
  ].join("\n");
};
