import { cookies, headers } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { retryReads, serverClient } from "./supabase";

/**
 * The signed-in player's Supabase client on the server. The website signs in
 * with cookies; the phone app (whose screens use lib/db/client.app.ts on the
 * phone itself) sends its session token as a bearer header to /api/app.
 */
export async function dbClient(): Promise<SupabaseClient | null> {
  const auth = (await headers()).get("authorization");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!auth?.startsWith("Bearer ") || !url || !anonKey) return serverClient(await cookies());

  const sb = createClient(url, anonKey, {
    global: { fetch: retryReads((input, init) => fetch(input, init)) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // A session held in memory, so getUser() and updateUser() work as with cookies.
  // The phone refreshes its own token before sending it; this one is never refreshed here.
  // A bad token leaves no session, so the player reads as signed out. Never return null:
  // the repository takes null for demo mode.
  await sb.auth.setSession({ access_token: auth.slice(7), refresh_token: "held-by-the-app" });
  return sb;
}
