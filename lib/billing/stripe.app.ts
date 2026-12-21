/**
 * The phone app's lib/billing/stripe (swapped in by the app build). Stripe's
 * secret key stays on the server: prices come from it through an action, and
 * checkout syncing happens there (the iPhone app sells through the App Store).
 */
import { planPricesAction } from "@/app/read-actions";

import type { Prices } from "./plans";

export const billingConfigured = () => true;
/** No prices shown, as on a server without Stripe, rather than no app at all when the phone is offline. */
export const planPrices = (): Promise<Prices> => planPricesAction().catch(() => ({ premium: null, pro: null }));
export const syncCheckout = async (_sessionId: string, _userId: string) => {};
export const syncUser = async (_userId: string) => {};
