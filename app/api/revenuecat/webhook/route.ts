import { appStoreConfigured, isUserId, syncAppStoreUser, webhookAuthorized } from "@/lib/billing/appstore";

/**
 * RevenueCat calls this when an App Store subscription starts, renews, changes,
 * lapses or moves to another account (TRANSFER). The Authorization header,
 * set to REVENUECAT_WEBHOOK_AUTH in RevenueCat's webhook settings, is the only
 * proof it came from RevenueCat. Each player named is re-read from RevenueCat;
 * a failed sync returns 500 and RevenueCat retries it.
 */
export async function POST(request: Request) {
  if (!appStoreConfigured() || !process.env.REVENUECAT_WEBHOOK_AUTH) return new Response("Webhook not configured", { status: 400 });
  if (!webhookAuthorized(request.headers.get("authorization"))) return new Response("Unauthorized", { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    event?: { app_user_id?: unknown; original_app_user_id?: unknown; transferred_from?: unknown[]; transferred_to?: unknown[] };
  } | null;
  const event = body?.event;
  const ids = new Set([event?.app_user_id, event?.original_app_user_id, ...(event?.transferred_from ?? []), ...(event?.transferred_to ?? [])]);
  for (const id of ids) if (isUserId(id)) await syncAppStoreUser(id);
  return Response.json({ received: true });
}
