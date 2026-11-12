"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { formatDuration } from "@/lib/dashboard/format";
import type { ClientWallet } from "@/lib/clients/types";

const subscribe = (notify: () => void) => { const timer = window.setInterval(notify, 1000); return () => window.clearInterval(timer); };
const snapshot = () => Date.now();
const serverSnapshot = () => 0;
export function ClientActiveSessionStat({ session, onExpire }: { session: NonNullable<ClientWallet["active_session"]>; onExpire: () => void }) {
  const now = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const expired = useRef(false);
  const paused = session.status === "paused";
  const remaining = Math.max(0, Math.ceil((new Date(session.ends_at).getTime() - now) / 1000));
  useEffect(() => {
    if (remaining > 0) { expired.current = false; return; }
    if (now && !paused && !expired.current) { expired.current = true; onExpire(); }
  }, [remaining, paused, now, onExpire]);
  return <div className="client-active-stat client-enter" role="group" aria-label={`Sesiune ${paused ? "în pauză" : "activă"} · ${session.device_name}`}>
    <p className="client-active-label"><span className={paused ? "client-session-dot paused" : "client-session-dot"} />{paused ? "Sesiune în pauză" : "Sesiune activă"}</p>
    <p className="client-active-time" role="timer" aria-live="off">{paused ? "În pauză" : now ? formatDuration(remaining) : "--:--:--"}</p>
    <p className="client-active-device">{session.device_name}</p>
  </div>;
}
