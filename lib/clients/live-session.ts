import type { ClientLiveSession } from "./types";

export function getClientLiveState(sessions: readonly ClientLiveSession[], now: number) {
  const current = sessions.filter(session => session.status === "paused" || (session.status === "active" && Date.parse(session.ends_at) > now));
  const paused = current.length > 0 && current.every(session => session.status === "paused");
  const stations = [...new Set(current.map(session => session.device_name))].join(", ");
  const label = current.length > 1 ? `${current.length} sesiuni${paused ? " în pauză" : ""}` : paused ? "În pauză" : current.length ? "În sesiune" : "Fără sesiune activă";
  return { current, paused, stations, label };
}

export function getClientSessionRemaining(session: ClientLiveSession, now: number): number | null {
  if (session.status === "paused") return session.remaining_seconds == null ? null : Math.max(0, Math.ceil(session.remaining_seconds));
  return Math.max(0, Math.ceil((Date.parse(session.ends_at) - now) / 1000));
}
