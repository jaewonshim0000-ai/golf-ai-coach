import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { serverClient } from "@/lib/db/supabase";

/**
 * Where emailed links land: turns the link into a session cookie.
 *
 * The confirm and reset emails carry `token_hash`, which works in any browser,
 * so a reset asked for in the phone app can be finished here. `code` is
 * Supabase's default link, which only opens where it was requested.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const requestedNext = url.searchParams.get("next") ?? "/home";
  const destination = new URL(requestedNext, url.origin);
  const next = destination.origin === url.origin ? destination.pathname + destination.search : "/home";

  const supabase = serverClient(await cookies());
  if (supabase) {
    const result =
      tokenHash && (type === "recovery" || type === "email")
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        : code
          ? await supabase.auth.exchangeCodeForSession(code)
          : null;
    if (result && !result.error) return NextResponse.redirect(new URL(next, url.origin));
  }

  return NextResponse.redirect(new URL("/login?error=auth", url.origin));
}
