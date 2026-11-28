"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { getThemeSnapshot, subscribeToTheme, type OraTheme } from "@/lib/theme";

/** One persistent theme boundary, independent of cached route content. */
export function WorkspaceTheme({ initialTheme, children }: { initialTheme: OraTheme; children: ReactNode }) {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  return <div data-ora-workspace-theme={theme} className="flex h-dvh overflow-hidden bg-[#080808] text-[#f5f3ef]">{children}</div>;
}
