"use client";
import { useEffect, useRef } from "react";
import { useSharedClock } from "@/hooks/useSharedClock";
import { formatDuration } from "@/lib/dashboard/format";
import type { ClientWallet } from "@/lib/clients/types";

export function ClientActiveSessionStat({ session, onExpire }: { session: NonNullable<ClientWallet["active_session"]>; onExpire: () => void }) {
  const now = useSharedClock();
  const expired = useRef(false);
  const paused = session.status === "paused";
  const remaining = Math.max(0, Math.ceil((new Date(session.ends_at).getTime() - now) / 1000));
  useEffect(() => {
    if (remaining > 0) { expired.current = false; return; }
    if (now && !paused && !expired.current) { expired.current = true; onExpire(); }
  }, [remaining, paused, now, onExpire]);
  return <div className="client-active-stat" data-motion="metric" data-motion-key="active-session" role="group" aria-label={`Sesiune ${paused ? "în pauză" : "activă"} · ${session.device_name}`}>
    <p className="client-active-label"><span className={paused ? "client-session-dot paused" : "client-session-dot"} />{paused ? "Sesiune în pauză" : "Sesiune activă"}</p>
    <strong className="client-active-time" role="timer" aria-live="off">{paused ? "În pauză" : now ? formatDuration(remaining) : "--:--:--"}</strong>
    <p className="client-active-device">{session.device_name}</p>
  </div>;
}
