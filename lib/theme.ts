export type OraTheme = "dark" | "light";
const THEME_EVENT = "ora-theme-change";
let fallbackTheme: OraTheme = "dark";

export function getThemeSnapshot(): OraTheme {
  const value = document.cookie.match(/(?:^|;\s*)ora-theme=(dark|light)(?:;|$)/)?.[1];
  return value === "light" || value === "dark" ? value : fallbackTheme;
}

export function subscribeToTheme(notify: () => void) {
  window.addEventListener(THEME_EVENT, notify);
  window.addEventListener("focus", notify);
  return () => {
    window.removeEventListener(THEME_EVENT, notify);
    window.removeEventListener("focus", notify);
  };
}

export function setOraTheme(theme: OraTheme) {
  fallbackTheme = theme;
  document.cookie = `ora-theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  window.dispatchEvent(new Event(THEME_EVENT));
}

// Inline filters survive the project's CSS processing and remain consistent across glass surfaces.
export const oraGlassStyle = {
  backdropFilter: "blur(28px) saturate(150%)",
  WebkitBackdropFilter: "blur(28px) saturate(150%)",
};
