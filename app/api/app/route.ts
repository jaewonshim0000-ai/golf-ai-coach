import { NextResponse } from "next/server";

import * as actions from "@/app/actions";
import * as billing from "@/app/billing-actions";
import * as calibration from "@/app/calibration-actions";
import * as personalDrills from "@/app/personal-drill-actions";
import * as reads from "@/app/read-actions";
import * as swingCoach from "@/app/swing-coach-actions";
import * as swingReference from "@/app/swing-reference-actions";
import { decodeArgs } from "@/lib/app-bundle/wire";

/**
 * The phone app's way into the server actions. Its screens are bundled in
 * the app and read the player's rows from Supabase themselves; everything
 * that needs the server (Claude, billing, plan limits) comes here instead,
 * with the session token as a bearer header (lib/db/client.ts).
 *
 * Every function here is already a public server action the website posts
 * to by id, so naming one opens nothing new.
 */
const ACTIONS: Record<string, unknown> = { ...actions, ...billing, ...calibration, ...personalDrills, ...reads, ...swingCoach, ...swingReference };

/** The app's own pages: capacitor://localhost on iPhone, https://localhost on Android, and a local preview. */
const APP_ORIGIN = /^(capacitor|https?):\/\/localhost(:\d+)?$/;

/** Max-Age lets the phone ask permission once in a while instead of before every action, which cost a whole extra trip. */
function cors(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  return APP_ORIGIN.test(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization", "Access-Control-Allow-Methods": "POST", "Access-Control-Max-Age": "7200", Vary: "Origin" }
    : {};
}

export function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: cors(request) });
}

export async function POST(request: Request) {
  const headers = cors(request);
  const form = await request.formData();
  const name = String(form.get("name") ?? "");
  const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : undefined;
  if (typeof action !== "function") return NextResponse.json({ error: "No such action." }, { status: 404, headers });

  try {
    const result = await action(...decodeArgs(form));
    return NextResponse.json({ result: result ?? null }, { headers });
  } catch (error) {
    // redirect() and notFound() throw; the app follows them itself.
    const digest = (error as { digest?: unknown })?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;")) {
      return NextResponse.json({ redirect: digest.split(";")[2] }, { headers });
    }
    if (typeof digest === "string" && digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404")) {
      return NextResponse.json({ notFound: true }, { headers });
    }
    console.error(`app action ${name}`, error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500, headers });
  }
}
