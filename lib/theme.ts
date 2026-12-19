/** The light/dark pick from Profile > Settings: kept on the device, applied before first paint (app/layout.tsx). */
export const THEME_KEY = "golfdoc-theme";
export const THEME_COLOR = { dark: "#141612", light: "#ece9e0" } as const;
export type Theme = keyof typeof THEME_COLOR;
