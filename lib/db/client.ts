import { cookies, headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

import { serverClient, tokenClient } from "./supabase";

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
  return tokenClient(auth.slice(7), url, anonKey);
}
