"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { getThemeSnapshot, setOraTheme, subscribeToTheme, type OraTheme } from "@/lib/theme";

export function ThemeSwitch({ initialTheme = "dark" }: { initialTheme?: OraTheme }) {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  return (
    <button type="button" role="switch" aria-label="Mod de noapte" aria-checked={theme === "dark"} onClick={() => setOraTheme(theme === "dark" ? "light" : "dark")} className="ora-theme-switch">
      <span aria-hidden="true" className="ora-theme-thumb" />
      <Sun aria-hidden="true" size={14} className="ora-theme-sun" />
      <Moon aria-hidden="true" size={14} className="ora-theme-moon" />
    </button>
  );
}
