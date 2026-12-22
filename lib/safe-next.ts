/**
 * Where to send a player after they sign in: a page on this site only, never
 * another site (`//evil.example`, `/\evil.example`) and never back to sign-in.
 */
export function safeNext(raw: string | null | undefined, fallback = "/home"): string {
  if (!raw) return fallback;
  const base = "https://golfdoc.invalid";
  try {
    const url = new URL(raw, base);
    const path = url.pathname + url.search;
    // A path starting "//" would be read as another site by the browser.
    if (url.origin !== base || url.pathname.startsWith("/login") || /^\/[/\\]/.test(path)) return fallback;
    return path;
  } catch {
    return fallback;
  }
}
