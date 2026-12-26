import { RedirectType, redirect } from "next/navigation";

import { browserClient } from "@/lib/db/supabase";

import { refreshData } from "./runtime";
import { encodeArgs } from "./wire";

/** The server the phone app sends its actions to. */
const SERVER = process.env.NEXT_PUBLIC_APP_SERVER || "https://www.golfdoc.golf";

/**
 * A server action called from the phone app: what the app build puts in
 * place of every "use server" export (next.config.mjs). It runs the real
 * action on the server through /api/app, signed in with the player's token.
 */
export async function callAction(name: string, args: unknown[], readOnly = false): Promise<unknown> {
  const sb = browserClient();
  const token = (await sb?.auth.getSession())?.data.session?.access_token;
  let data: { result?: unknown; redirect?: string; notFound?: boolean; error?: string };
  try {
    const response = await fetch(`${SERVER}/api/app`, {
      method: "POST",
      body: encodeArgs(name, args),
      headers: token ? { authorization: `Bearer ${token}` } : undefined,
    });
    data = await response.json();
  } catch {
    throw new Error("Can't reach GolfDoc. Check your connection and try again.");
  }
  // Anything else may have changed the player's data, so the screens load again.
  if (!readOnly) refreshData();
  if (data.redirect) {
    // Sent to sign in: the server no longer knows this session, so the phone forgets it too.
    if (data.redirect.startsWith("/login")) await sb?.auth.signOut({ scope: "local" });
    // Stripe and the like open outside the app; its own screens stay where they are.
    if (/^https?:/.test(data.redirect)) return void window.location.assign(data.redirect);
    // As on the website, a redirected action ends with Next's redirect error, and the
    // router moves. It must end: React holds every navigation back while a form's
    // action is unsettled, so a promise left hanging here froze the app.
    redirect(data.redirect, RedirectType.push);
  }
  if (data.notFound) throw new Error("That isn't here any more.");
  if (data.error) throw new Error(data.error);
  return data.result;
}
