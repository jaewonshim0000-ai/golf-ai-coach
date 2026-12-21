import type { SupabaseClient } from "@supabase/supabase-js";

import { browserClient } from "./supabase";

/**
 * The phone app's replacement for lib/db/client.ts (swapped in by the app
 * build, next.config.mjs): screens read the player's own rows straight from
 * Supabase on the phone, which row-level security keeps to their own.
 */
export async function dbClient(): Promise<SupabaseClient | null> {
  return browserClient();
}
