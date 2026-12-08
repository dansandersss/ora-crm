"use client";
import { useEffect } from "react";

/** Poll only visible pages; hooks keep their own in-flight and stale-response guards. */
export function useVisiblePolling(update: () => void, intervalMs: number | null, onActivity = update) {
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") update(); };
    const activity = () => { if (document.visibilityState === "visible") onActivity(); };
    const interval = intervalMs ? window.setInterval(refresh, intervalMs) : undefined;
    window.addEventListener("focus", refresh);
    window.addEventListener("ora:activity", activity);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", refresh); window.removeEventListener("ora:activity", activity); document.removeEventListener("visibilitychange", refresh); };
  }, [intervalMs, onActivity, update]);
}
