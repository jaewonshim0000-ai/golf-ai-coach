import { createBrowserClient, createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase wiring.
 *
 * The repository requires a configured connection unless demo mode is
 * explicitly enabled. Never silently send real players into shared demo data.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function supabaseConfigured(): boolean {
  return Boolean(url && anonKey);
}

/**
 * The service-role client: bypasses row-level security, so server code only,
 * and only after checking who is asking. Null when the key isn't set.
 */
export function serviceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** How late a change made on another device can show on a phone left open. */
const REMEMBER_MS = 60_000;
const remembered = new Map<string, Promise<Response>>();
let rememberedSince = 0;

/** The player's data may have changed: the phone's next reads ask again. */
export function forgetReads() {
  remembered.clear();
}

/**
 * The phone app's reads, answered from memory until something changes. Each of
 * its screens asks who the player is and then for their whole game, so without
 * this every tab waited for the same rows again. Failed reads are not kept, and
 * any write forgets the lot; lib/app-bundle/runtime.ts does the same after an action.
 */
export function rememberReads(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method !== "GET" && method !== "HEAD") return base(input, init).finally(forgetReads);

    if (Date.now() - rememberedSince > REMEMBER_MS) {
      forgetReads();
      rememberedSince = Date.now();
    }
    const key = JSON.stringify([method, input instanceof Request ? input.url : String(input), [...new Headers(init?.headers)]]);
    let read = remembered.get(key);
    if (!read) {
      const asked = (read = base(input, init));
      remembered.set(key, asked);
      const drop = () => void (remembered.get(key) === asked && remembered.delete(key));
      asked.then((response) => response.ok || drop(), drop);
    }
    return (await read).clone();
  };
}

let appClient: SupabaseClient | undefined;

export function browserClient(): SupabaseClient | null {
  if (!url || !anonKey) return null;
  // The phone app has no server to share cookies with (and capacitor:// pages
  // keep none), so it holds its session in local storage and refreshes it itself.
  if (process.env.NEXT_PUBLIC_APP_BUNDLE === "1") {
    return (appClient ??= createClient(url, anonKey, {
      global: { fetch: rememberReads((input, init) => fetch(input, init)) },
      auth: { storage: localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    }));
  }
  return createBrowserClient(url, anonKey);
}

/** The client library already retries reads on 503, 520 and network failure. */
const GATEWAY_ERRORS = new Set([500, 502, 504]);

/**
 * Retry reads on the gateway errors the client library passes straight
 * through. One such reply, with an empty body, failed a production page.
 * Writes are never repeated.
 */
export function retryReads(base: typeof fetch, delayMs = 250): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    for (let attempt = 1; ; attempt++) {
      const response = await base(input, init);
      if (attempt >= 3 || (method !== "GET" && method !== "HEAD") || !GATEWAY_ERRORS.has(response.status)) return response;
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  };
}

/**
 * A phone player's client on the server, from the session token their app sent.
 * The token is handed over as it is, like the website's cookies: `setSession()`
 * would ask Supabase Auth about it each time, and every repository call makes a
 * client. The pages and actions check who it is with `getUser()`, and the
 * database refuses a bad token itself. The app refreshes its own token, so the
 * expiry given here only keeps the library from trying to.
 */
export function tokenClient(token: string, projectUrl: string, key: string, base: typeof fetch = (input, init) => fetch(input, init)): SupabaseClient {
  // The empty user stops the library fetching one at startup; ask getUser(), never session.user.
  const session = JSON.stringify({ access_token: token, refresh_token: "held-by-the-app", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: {} });
  return createClient(projectUrl, key, {
    global: { fetch: retryReads(base) },
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: { getItem: (name) => (name.endsWith("-auth-token") ? session : null), setItem: () => {}, removeItem: () => {} },
    },
  });
}

type CookieStore = {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options?: Record<string, unknown>): void;
  setAll?(values: { name: string; value: string; options: Record<string, unknown> }[]): void;
};

/**
 * Server client. `cookies()` is passed in rather than imported so this module
 * stays usable from route handlers, server actions and middleware alike.
 */
export function serverClient(store: CookieStore): SupabaseClient | null {
  if (!url || !anonKey) return null;
  return createServerClient(url, anonKey, {
    global: { fetch: retryReads((input, init) => fetch(input, init)) },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (cookiesToSet) => {
        try {
          if (store.setAll) { store.setAll(cookiesToSet); return; }
          for (const { name, value, options } of cookiesToSet) {
            store.set(name, value, options as Record<string, unknown>);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Middleware refreshes the session instead.
        }
      },
    },
  });
}
