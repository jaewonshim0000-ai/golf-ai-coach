/**
 * The phone app's static pages exist once per route, with "_" standing in
 * for every [param] (scripts/build-app.ts). These map a real address such as
 * /rounds/8f3c/play onto that file and read the real params back out.
 */

/** "/rounds/[id]/play" → ["rounds", "[id]", "play"] */
const parts = (path: string) => path.split("/").filter(Boolean);
const isParam = (segment: string) => segment.startsWith("[") && segment.endsWith("]");

/** The route a path belongs to: an exact static route first, else the first pattern that fits. */
export function routeFor(routes: string[], pathname: string): string | undefined {
  const path = parts(pathname);
  const fits = (route: string, params: boolean) => {
    const segments = parts(route);
    return segments.length === path.length && segments.every((segment, i) => (params && isParam(segment)) || segment === path[i]);
  };
  return routes.find((route) => fits(route, false)) ?? routes.find((route) => fits(route, true));
}

/** The file a path is exported as: its route with every param as "_". */
export function staticPath(routes: string[], pathname: string): string {
  const route = routeFor(routes, pathname);
  if (!route) return pathname;
  return "/" + parts(route).map((segment, i) => (isParam(segment) ? "_" : parts(pathname)[i])).join("/");
}

/** { id: "8f3c" } for /rounds/8f3c/play against /rounds/[id]/play. */
export function paramsFor(route: string, pathname: string): Record<string, string> {
  const path = parts(pathname);
  const params: Record<string, string> = {};
  parts(route).forEach((segment, i) => {
    if (isParam(segment)) params[segment.slice(1, -1)] = decodeURIComponent(path[i] ?? "");
  });
  return params;
}

/** Where a reload left the player; RESUME saves it and AppRuntime goes back to it. */
export const RESUME_KEY = "golfdoc-resume";

/**
 * The app serves its root page for any address it is reloaded at, so this
 * inline script (app/layout.tsx, app build only) notes the address and moves
 * to "/" before Next starts.
 */
export const RESUME = `try{var p=location.pathname;if(p!=="/"&&p!=="/index.html"){sessionStorage.setItem("${RESUME_KEY}",p+location.search+location.hash);history.replaceState(null,"","/")}}catch(e){};`;
